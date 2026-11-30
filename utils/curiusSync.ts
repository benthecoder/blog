import { gzipSync } from "node:zlib";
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
  planSoftDeletes,
} from "@/utils/curiusInvariants";

export type SyncMode = "full" | "incremental";

export type SyncOptions = {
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
  await recordSyncState(sql, { mode, now: new Date(), counts });
  return {
    mode,
    fetched: synced.fetched,
    upserted: synced.upserted,
    unchanged: synced.unchanged,
    deleted: synced.deleted,
    restored: synced.restored,
    counts,
  };
}

async function recordSyncState(
  sql: Sql,
  {
    mode,
    now,
    counts,
  }: {
    mode: SyncMode;
    now: Date;
    counts: CuriusCounts;
  }
): Promise<void> {
  const nowIso = now.toISOString();
  const fullAt = mode === "full" ? nowIso : null;
  await sql`
    UPDATE curius_sync_state
    SET last_full_at = COALESCE(${fullAt}::timestamptz, last_full_at),
        last_incremental_at = ${nowIso}::timestamptz,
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

// The snapshot is only ever written to a local, gitignored file by
// `pnpm curius:export`. The blog's R2 bucket is publicly readable through
// R2_PUBLIC_URL (public access covers every key, "private/" included), so the
// cron must never upload this there. A separate bucket with public access off
// (R2_PRIVATE_BUCKET) could bring back an automatic weekly upload.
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
