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
  type CuriusCounts,
  type Sql,
} from "@/utils/curiusDb";
import { fetchAllCuriusBookmarks, fetchCuriusPage } from "@/utils/curiusFetch";
import { CURIUS_PAGE_SIZE } from "@/utils/curiusParse";

export type SyncMode = "full" | "incremental";

export type SyncResult = {
  mode: SyncMode;
  fetched: number;
  upserted: number;
  unchanged: number;
  deleted: number;
  restored: number;
  counts: CuriusCounts;
  exportKey: string | null;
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

function prepareSave(raw: CuriusRawBookmark): PreparedSave {
  const save = toRecord(raw);
  const parts = countParts(save);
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

async function upsertBookmarks(
  sql: Sql,
  bookmarks: CuriusRawBookmark[],
  hashes: Map<string, { hash: string; deleted: boolean }>
): Promise<{ upserted: number; unchanged: number; restored: number }> {
  let unchanged = 0;
  let restored = 0;
  const toWrite: PreparedSave[] = [];
  for (const raw of bookmarks) {
    const row = prepareSave(raw);
    const previous = hashes.get(row.id);
    if (previous && previous.hash === row.content_hash && !previous.deleted) {
      unchanged += 1;
      continue;
    }
    if (previous?.deleted) restored += 1;
    toWrite.push(row);
  }
  for (let index = 0; index < toWrite.length; index += 80) {
    const chunk = toWrite.slice(index, index + 80);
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
    for (const row of chunk) {
      hashes.set(row.id, { hash: row.content_hash, deleted: false });
    }
  }
  return { upserted: toWrite.length - restored, unchanged, restored };
}

export async function syncCuriusLibrary(
  mode: SyncMode,
  options: { export?: boolean } = {}
): Promise<SyncResult> {
  const sql = curiusSql({ timeoutMs: 300_000 });
  await ensureCuriusTables(sql);

  let fetched = 0;
  let upserted = 0;
  let unchanged = 0;
  let restored = 0;
  const seen = new Set<string>();

  const hashes = await loadHashes(sql);
  if (mode === "incremental") {
    for (let page = 0; page < 40; page++) {
      const batch = await fetchCuriusPage(page);
      if (!batch.length) break;
      fetched += batch.length;
      for (const raw of batch) seen.add(String(raw.id));
      const result = await upsertBookmarks(sql, batch, hashes);
      upserted += result.upserted;
      unchanged += result.unchanged;
      restored += result.restored;
      const allKnown = batch.every((raw) => hashes.has(String(raw.id)));
      if (allKnown && result.unchanged === batch.length) break;
      if (batch.length < CURIUS_PAGE_SIZE) break;
    }
  } else {
    const bookmarks = await fetchAllCuriusBookmarks();
    fetched = bookmarks.length;
    for (const raw of bookmarks) seen.add(String(raw.id));
    const result = await upsertBookmarks(sql, bookmarks, hashes);
    upserted = result.upserted;
    unchanged = result.unchanged;
    restored = result.restored;
  }

  let deleted = 0;
  if (mode === "full" && seen.size > 0) {
    const ids = [...seen];
    const marked = (await sql`
      UPDATE curius_saves
      SET deleted_at = now()
      WHERE deleted_at IS NULL
        AND NOT (id = ANY(${ids}::text[]))
      RETURNING id
    `) as { id: string }[];
    deleted = marked.length;
  }

  const counts = await countCuriusLibrary(sql);
  let exportKey: string | null = null;
  if (options.export) {
    exportKey = await exportCuriusLibraryToR2(sql).catch((error: unknown) => {
      console.warn(
        "curius export skipped:",
        error instanceof Error ? error.message : error
      );
      return null;
    });
  }

  const now = new Date().toISOString();
  if (mode === "full") {
    await sql`
      UPDATE curius_sync_state
      SET last_full_at = ${now}::timestamptz,
          last_incremental_at = ${now}::timestamptz,
          last_export_at = CASE WHEN ${exportKey}::text IS NULL THEN last_export_at ELSE ${now}::timestamptz END,
          last_export_key = COALESCE(${exportKey}, last_export_key),
          last_counts = ${JSON.stringify(counts)}::jsonb
      WHERE id = 1
    `;
  } else {
    await sql`
      UPDATE curius_sync_state
      SET last_incremental_at = ${now}::timestamptz,
          last_export_at = CASE WHEN ${exportKey}::text IS NULL THEN last_export_at ELSE ${now}::timestamptz END,
          last_export_key = COALESCE(${exportKey}, last_export_key),
          last_counts = ${JSON.stringify(counts)}::jsonb
      WHERE id = 1
    `;
  }

  return {
    mode,
    fetched,
    upserted,
    unchanged,
    deleted,
    restored,
    counts,
    exportKey,
  };
}

export async function shouldRunFullSync(
  sql: Sql = curiusSql()
): Promise<boolean> {
  const [row] = (await sql`
    SELECT last_full_at FROM curius_sync_state WHERE id = 1
  `) as { last_full_at: Date | string | null }[];
  const last = row?.last_full_at ? new Date(row.last_full_at).getTime() : 0;
  if (!last) return true;
  return Date.now() - last >= 7 * 24 * 60 * 60 * 1000;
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
  sql: Sql = curiusSql()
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
    })
  );
  return key;
}
