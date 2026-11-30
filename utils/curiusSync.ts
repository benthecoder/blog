import { gzipSync } from "node:zlib";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import {
  contentHashOf,
  countParts,
  normalizeUrl,
  searchTextOf,
  toRecord,
  type CuriusRawBookmark,
} from "@/utils/curiusParse";
import {
  countCuriusLibrary,
  curiusSql,
  ensureCuriusTables,
  loadHashes,
  loadSyncState,
  type CuriusCounts,
  type HashRow,
  type Sql,
} from "@/utils/curiusDb";
import { fetchAllCuriusBookmarks, fetchCuriusPage } from "@/utils/curiusFetch";
import {
  CURIUS_FULL_SYNC_INTERVAL_MS,
  CURIUS_PAGES_MAX,
  CURIUS_PAGE_SIZE,
  CURIUS_UPSERT_ROWS_PER_BATCH,
  CuriusSyncError,
  assertCuriusSave,
  assertFetchCoversLive,
  assertSaveCounts,
  exportIsDue,
  exportIsStale,
  planSoftDeletes,
} from "@/utils/curiusInvariants";

export type SyncMode = "full" | "incremental";

export type SyncOptions = {
  /** "due" exports when the last export is a week old or missing. */
  export: "always" | "due" | "never";
  allowMassDelete: boolean;
  /** One deadline shared by every Curius fetch and every query. */
  deadlineMs: number;
};

export type SyncResult = {
  mode: SyncMode;
  fetched: number;
  upserted: number;
  unchanged: number;
  deleted: number;
  restored: number;
  counts: CuriusCounts;
  exportKey: string | null;
  exportError: string | null;
  /** True when no export has succeeded within CURIUS_EXPORT_AGE_MS_MAX. */
  exportStale: boolean;
};

type PreparedSave = {
  id: string;
  url: string;
  normalized_url: string;
  title: string;
  host: string;
  tags: unknown;
  created_at: string;
  raw: CuriusRawBookmark;
  search_text: string;
  content_hash: string;
  passages: unknown;
  notes: unknown;
  highlight_count: number;
  comment_count: number;
  note_count: number;
};

type UpsertTally = { upserted: number; unchanged: number; restored: number };

export function prepareSave(raw: CuriusRawBookmark): PreparedSave {
  const save = toRecord(raw);
  assertCuriusSave(save);
  const parts = countParts(save);
  assertSaveCounts(save, parts);
  return {
    id: save.id,
    url: save.url,
    normalized_url: normalizeUrl(save.url),
    title: save.title,
    host: save.host,
    tags: save.tags,
    created_at: new Date(save.createdAt).toISOString(),
    raw,
    search_text: searchTextOf(save),
    content_hash: contentHashOf(save),
    passages: save.passages,
    notes: save.notes,
    highlight_count: parts.highlights,
    comment_count: parts.comments,
    note_count: parts.notes,
  };
}

/** Pure: which fetched saves need a write, given the stored hashes. */
export function planUpserts(
  bookmarks: readonly CuriusRawBookmark[],
  hashes: ReadonlyMap<string, HashRow>
): { rows: PreparedSave[]; unchanged: number; restored: number } {
  const rows: PreparedSave[] = [];
  let unchanged = 0;
  let restored = 0;
  for (const raw of bookmarks) {
    const row = prepareSave(raw);
    const previous = hashes.get(row.id);
    if (previous && previous.hash === row.content_hash && !previous.deleted) {
      unchanged += 1;
      continue;
    }
    if (previous?.deleted) restored += 1;
    rows.push(row);
  }
  return { rows, unchanged, restored };
}

async function writeSaves(sql: Sql, rows: PreparedSave[]): Promise<void> {
  for (
    let index = 0;
    index < rows.length;
    index += CURIUS_UPSERT_ROWS_PER_BATCH
  ) {
    const chunk = rows.slice(index, index + CURIUS_UPSERT_ROWS_PER_BATCH);
    await sql`
      INSERT INTO curius_saves (
        id, url, normalized_url, title, host, tags, created_at, modified_at,
        raw, search_text, content_hash, passages, notes,
        highlight_count, comment_count, note_count, synced_at, deleted_at
      )
      SELECT
        id, url, normalized_url, title, host, tags, created_at, now(),
        raw, search_text, content_hash, passages, notes,
        highlight_count, comment_count, note_count, now(), NULL
      FROM json_to_recordset(${JSON.stringify(chunk)}::json)
      AS x(
        id text, url text, normalized_url text, title text, host text,
        tags jsonb, created_at timestamptz, raw jsonb, search_text text,
        content_hash text, passages jsonb, notes jsonb,
        highlight_count integer, comment_count integer, note_count integer
      )
      ON CONFLICT (id) DO UPDATE SET
        url = EXCLUDED.url,
        normalized_url = EXCLUDED.normalized_url,
        title = EXCLUDED.title,
        host = EXCLUDED.host,
        tags = EXCLUDED.tags,
        created_at = EXCLUDED.created_at,
        modified_at = CASE
          WHEN curius_saves.content_hash = EXCLUDED.content_hash
          THEN curius_saves.modified_at
          ELSE now()
        END,
        raw = EXCLUDED.raw,
        search_text = EXCLUDED.search_text,
        content_hash = EXCLUDED.content_hash,
        passages = EXCLUDED.passages,
        notes = EXCLUDED.notes,
        highlight_count = EXCLUDED.highlight_count,
        comment_count = EXCLUDED.comment_count,
        note_count = EXCLUDED.note_count,
        synced_at = now(),
        deleted_at = NULL
    `;
  }
}

async function upsertBookmarks(
  sql: Sql,
  bookmarks: readonly CuriusRawBookmark[],
  hashes: Map<string, HashRow>
): Promise<UpsertTally> {
  const plan = planUpserts(bookmarks, hashes);
  await writeSaves(sql, plan.rows);
  for (const row of plan.rows) {
    hashes.set(row.id, { hash: row.content_hash, deleted: false });
  }
  return {
    upserted: plan.rows.length - plan.restored,
    unchanged: plan.unchanged,
    restored: plan.restored,
  };
}

function addTally(total: UpsertTally, part: UpsertTally): UpsertTally {
  return {
    upserted: total.upserted + part.upserted,
    unchanged: total.unchanged + part.unchanged,
    restored: total.restored + part.restored,
  };
}

/** Newest pages until a page is entirely known and unchanged. */
async function syncIncremental(
  sql: Sql,
  hashes: Map<string, HashRow>,
  deadline: AbortSignal
): Promise<UpsertTally & { fetched: number }> {
  let tally: UpsertTally = { upserted: 0, unchanged: 0, restored: 0 };
  let fetched = 0;
  for (let page = 0; page < CURIUS_PAGES_MAX; page++) {
    const batch = await fetchCuriusPage(page, deadline);
    fetched += batch.length;
    const allKnown = batch.every((raw) => hashes.has(String(raw.id)));
    const result = await upsertBookmarks(sql, batch, hashes);
    tally = addTally(tally, result);
    if (allKnown && result.unchanged === batch.length)
      return { ...tally, fetched };
    if (batch.length < CURIUS_PAGE_SIZE) return { ...tally, fetched };
  }
  throw new CuriusSyncError(
    `incremental sync changed all ${CURIUS_PAGES_MAX} pages; run a full sync`
  );
}

/** Every save, then soft-delete what Curius no longer returns, within limits. */
async function syncFull(
  sql: Sql,
  hashes: Map<string, HashRow>,
  deadline: AbortSignal,
  allowMassDelete: boolean
): Promise<UpsertTally & { fetched: number; deleted: number }> {
  const liveIds = [...hashes]
    .filter(([, row]) => !row.deleted)
    .map(([id]) => id);
  const bookmarks = await fetchAllCuriusBookmarks(deadline);
  assertFetchCoversLive({
    fetchedCount: bookmarks.length,
    liveCount: liveIds.length,
    allowMassDelete,
  });
  const seenIds = new Set(bookmarks.map((raw) => String(raw.id)));
  const deleteIds = planSoftDeletes({ liveIds, seenIds, allowMassDelete });
  const tally = await upsertBookmarks(sql, bookmarks, hashes);
  let deleted = 0;
  if (deleteIds.length > 0) {
    const marked = (await sql`
      UPDATE curius_saves
      SET deleted_at = now()
      WHERE deleted_at IS NULL AND id = ANY(${deleteIds}::text[])
      RETURNING id
    `) as { id: string }[];
    deleted = marked.length;
  }
  return { ...tally, fetched: bookmarks.length, deleted };
}

async function runExport(
  sql: Sql,
  wanted: SyncOptions["export"],
  lastExportAt: Date | null,
  deadline: AbortSignal
): Promise<{ key: string | null; error: string | null }> {
  const due =
    wanted === "always" ||
    (wanted === "due" && exportIsDue(lastExportAt, Date.now()));
  if (!due) return { key: null, error: null };
  try {
    return { key: await exportCuriusLibraryToR2(sql, deadline), error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("curius export failed:", message);
    return { key: null, error: message };
  }
}

export async function syncCuriusLibrary(
  mode: SyncMode,
  options: SyncOptions
): Promise<SyncResult> {
  const deadline = AbortSignal.timeout(options.deadlineMs);
  const sql = curiusSql({ signal: deadline, timeoutMs: null });
  await ensureCuriusTables(sql);
  const hashes = await loadHashes(sql);
  const synced =
    mode === "full"
      ? await syncFull(sql, hashes, deadline, options.allowMassDelete)
      : { ...(await syncIncremental(sql, hashes, deadline)), deleted: 0 };

  const counts = await countCuriusLibrary(sql);
  const before = await loadSyncState(sql);
  const exported = await runExport(
    sql,
    options.export,
    before.lastExportAt,
    deadline
  );
  const now = new Date();
  await recordSyncState(sql, { mode, now, counts, exported });
  const lastExportAt = exported.key ? now : before.lastExportAt;
  return {
    mode,
    fetched: synced.fetched,
    upserted: synced.upserted,
    unchanged: synced.unchanged,
    deleted: synced.deleted,
    restored: synced.restored,
    counts,
    exportKey: exported.key,
    exportError: exported.error,
    exportStale: exportIsStale(lastExportAt, now.getTime()),
  };
}

async function recordSyncState(
  sql: Sql,
  {
    mode,
    now,
    counts,
    exported,
  }: {
    mode: SyncMode;
    now: Date;
    counts: CuriusCounts;
    exported: { key: string | null; error: string | null };
  }
): Promise<void> {
  const nowIso = now.toISOString();
  const fullAt = mode === "full" ? nowIso : null;
  await sql`
    UPDATE curius_sync_state
    SET last_full_at = COALESCE(${fullAt}::timestamptz, last_full_at),
        last_incremental_at = ${nowIso}::timestamptz,
        last_export_at = CASE WHEN ${exported.key}::text IS NULL THEN last_export_at ELSE ${nowIso}::timestamptz END,
        last_export_key = COALESCE(${exported.key}, last_export_key),
        last_export_error = CASE
          WHEN ${exported.key}::text IS NOT NULL THEN NULL
          ELSE COALESCE(${exported.error}, last_export_error)
        END,
        last_counts = ${JSON.stringify(counts)}::jsonb
    WHERE id = 1
  `;
}

export async function shouldRunFullSync(
  sql: Sql = curiusSql()
): Promise<boolean> {
  const { lastFullAt } = await loadSyncState(sql);
  if (!lastFullAt) return true;
  return Date.now() - lastFullAt.getTime() >= CURIUS_FULL_SYNC_INTERVAL_MS;
}

export async function exportCuriusSnapshot(
  sql: Sql = curiusSql()
): Promise<Buffer> {
  const rows = await sql`
    SELECT id, url, normalized_url, title, host, tags, created_at, modified_at,
           raw, passages, notes, highlight_count, comment_count, note_count,
           synced_at, deleted_at
    FROM curius_saves
    ORDER BY created_at DESC, id
  `;
  const lines =
    rows.map((row) => JSON.stringify(row)).join("\n") +
    (rows.length ? "\n" : "");
  return gzipSync(Buffer.from(lines, "utf8"));
}

async function exportCuriusLibraryToR2(
  sql: Sql,
  deadline: AbortSignal
): Promise<string> {
  const { getR2Client, r2Bucket } = await import("@/utils/r2");
  const body = await exportCuriusSnapshot(sql);
  const day = new Date().toISOString().slice(0, 10);
  const key = `private/curius/curius-saves-${day}.jsonl.gz`;
  await getR2Client().send(
    new PutObjectCommand({
      Bucket: r2Bucket(),
      Key: key,
      Body: body,
      ContentType: "application/gzip",
      ContentEncoding: "gzip",
      CacheControl: "private, no-store",
    }),
    { abortSignal: deadline }
  );
  return key;
}
