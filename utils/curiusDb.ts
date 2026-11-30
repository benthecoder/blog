import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { normalizeUrl } from "@/utils/curiusParse";
import { assertCuriusSave } from "@/utils/curiusInvariants";
import type { CuriusRecord, CuriusSave } from "@/utils/curiusSearch";

const TIMEOUT_MS = 20_000;

export type Sql = NeonQueryFunction<false, false>;

export function curiusSql(options?: {
  signal?: AbortSignal;
  timeoutMs?: number | null;
}): Sql {
  const url = process.env.POSTGRES_URL;
  if (!url) throw new Error("POSTGRES_URL is required");
  const timeoutMs =
    options && "timeoutMs" in options ? options.timeoutMs : TIMEOUT_MS;
  const signals = [
    ...(timeoutMs ? [AbortSignal.timeout(timeoutMs)] : []),
    ...(options?.signal ? [options.signal] : []),
  ];
  return neon(url, {
    fetchOptions: signals.length
      ? { signal: AbortSignal.any(signals) }
      : undefined,
  });
}

export async function ensureCuriusTables(
  sql: Sql = curiusSql()
): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS curius_saves (
      id text PRIMARY KEY,
      url text NOT NULL,
      normalized_url text NOT NULL,
      title text NOT NULL,
      host text NOT NULL,
      tags jsonb NOT NULL DEFAULT '[]'::jsonb,
      created_at timestamptz NOT NULL,
      modified_at timestamptz,
      raw jsonb NOT NULL,
      search_text text NOT NULL DEFAULT '',
      content_hash text NOT NULL,
      passages jsonb NOT NULL DEFAULT '[]'::jsonb,
      notes jsonb NOT NULL DEFAULT '[]'::jsonb,
      highlight_count integer NOT NULL DEFAULT 0,
      comment_count integer NOT NULL DEFAULT 0,
      note_count integer NOT NULL DEFAULT 0,
      synced_at timestamptz NOT NULL DEFAULT now(),
      deleted_at timestamptz
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS curius_saves_normalized_url_idx ON curius_saves (normalized_url)`;
  await sql`CREATE INDEX IF NOT EXISTS curius_saves_created_at_idx ON curius_saves (created_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS curius_saves_deleted_at_idx ON curius_saves (deleted_at)`;
  await sql`CREATE INDEX IF NOT EXISTS curius_saves_search_text_idx ON curius_saves USING gin (to_tsvector('simple', search_text))`;
  await sql`
    CREATE TABLE IF NOT EXISTS curius_sync_state (
      id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      last_incremental_at timestamptz,
      last_full_at timestamptz,
      last_export_at timestamptz,
      last_export_key text,
      last_counts jsonb
    )
  `;
  await sql`
    ALTER TABLE curius_sync_state
    ADD COLUMN IF NOT EXISTS last_export_error text
  `;
  await sql`
    INSERT INTO curius_sync_state (id)
    VALUES (1)
    ON CONFLICT (id) DO NOTHING
  `;
}

export type SaveRow = {
  id: string;
  url: string;
  title: string;
  host: string;
  tags: CuriusRecord["tags"];
  created_at: Date | string;
  passages: CuriusSave["passages"];
  notes: string[];
};

function asIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

export function recordFromRow(row: SaveRow): CuriusSave {
  const passages = Array.isArray(row.passages) ? row.passages : [];
  const notes = Array.isArray(row.notes) ? row.notes : [];
  const tags = Array.isArray(row.tags) ? row.tags : [];
  const save: CuriusSave = {
    id: String(row.id),
    url: row.url,
    title: row.title,
    host: row.host,
    createdAt: asIso(row.created_at),
    tags,
    notes,
    highlights: passages.map((passage) => passage.text).filter(Boolean),
    comments: passages.flatMap((passage) => passage.comments ?? []),
    passages,
    thoughts: [],
  };
  // Paired with the same check in prepareSave, before the row was written.
  assertCuriusSave(save);
  return save;
}

export async function loadCuriusRecordsFromDb(
  sql: Sql = curiusSql()
): Promise<CuriusSave[]> {
  const rows = (await sql`
    SELECT id, url, title, host, tags, created_at, passages, notes
    FROM curius_saves
    WHERE deleted_at IS NULL
    ORDER BY created_at DESC
  `) as SaveRow[];
  return rows.map(recordFromRow);
}

export async function loadCuriusSaveFromDb(
  id: string,
  sql: Sql = curiusSql()
): Promise<CuriusSave | null> {
  const rows = (await sql`
    SELECT id, url, title, host, tags, created_at, passages, notes
    FROM curius_saves
    WHERE id = ${id} AND deleted_at IS NULL
    LIMIT 1
  `) as SaveRow[];
  const row = rows[0];
  if (!row) return null;
  const save = recordFromRow(row);
  save.thoughts = await thoughtsForUrl(save.url, sql);
  return save;
}

async function thoughtsForUrl(
  url: string,
  sql: Sql = curiusSql()
): Promise<CuriusSave["thoughts"]> {
  const target = normalizeUrl(url);
  if (!target) return [];
  const rows = (await sql`
    SELECT id, content, link
    FROM tweets
    WHERE link IS NOT NULL AND link <> ''
  `) as { id: number; content: string; link: string }[];
  return rows
    .filter((row) => normalizeUrl(row.link) === target)
    .map((row) => ({ id: row.id, content: row.content }));
}

export type LinkedThought = { id: number; content: string };

/** Latest thought attached to each normalized URL. */
export async function loadLatestThoughtsByUrl(
  sql: Sql = curiusSql()
): Promise<Map<string, LinkedThought>> {
  const rows = (await sql`
    SELECT id, content, link
    FROM tweets
    WHERE link IS NOT NULL AND link <> ''
    ORDER BY created_at DESC
  `) as { id: number; content: string; link: string }[];
  const latest = new Map<string, LinkedThought>();
  for (const row of rows) {
    const key = normalizeUrl(row.link);
    if (!key || latest.has(key)) continue;
    latest.set(key, { id: row.id, content: row.content });
  }
  return latest;
}

export type WeekThought = {
  id: number;
  content: string;
  link: string | null;
  linkTitle: string | null;
  createdAt: string;
};

export async function loadThoughtsInRange(
  start: Date,
  end: Date,
  sql: Sql = curiusSql()
): Promise<WeekThought[]> {
  const rows = (await sql`
    SELECT id, content, link, link_title, created_at
    FROM tweets
    WHERE created_at >= ${start.toISOString()}
      AND created_at < ${end.toISOString()}
    ORDER BY created_at ASC
  `) as {
    id: number;
    content: string;
    link: string | null;
    link_title: string | null;
    created_at: Date | string;
  }[];
  return rows.map((row) => ({
    id: row.id,
    content: row.content,
    link: row.link,
    linkTitle: row.link_title,
    createdAt: asIso(row.created_at),
  }));
}

export type HashRow = { hash: string; deleted: boolean };

export type SyncState = {
  lastFullAt: Date | null;
  lastExportAt: Date | null;
  lastExportError: string | null;
};

function asDate(value: Date | string | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(
      `curius_sync_state holds an invalid date: ${String(value)}`
    );
  }
  return date;
}

export async function loadSyncState(
  sql: Sql = curiusSql()
): Promise<SyncState> {
  const [row] = (await sql`
    SELECT last_full_at, last_export_at, last_export_error
    FROM curius_sync_state WHERE id = 1
  `) as {
    last_full_at: Date | string | null;
    last_export_at: Date | string | null;
    last_export_error: string | null;
  }[];
  return {
    lastFullAt: asDate(row?.last_full_at),
    lastExportAt: asDate(row?.last_export_at),
    lastExportError: row?.last_export_error ?? null,
  };
}

export async function loadHashes(
  sql: Sql = curiusSql()
): Promise<Map<string, HashRow>> {
  const rows = (await sql`
    SELECT id, content_hash, deleted_at FROM curius_saves
  `) as {
    id: string;
    content_hash: string;
    deleted_at: Date | string | null;
  }[];
  return new Map(
    rows.map((row) => [
      String(row.id),
      { hash: row.content_hash, deleted: Boolean(row.deleted_at) },
    ])
  );
}

export type CuriusCounts = {
  saves: number;
  highlights: number;
  comments: number;
  notes: number;
  savesWithHighlights: number;
  savesWithComments: number;
  savesWithNotes: number;
};

export async function countCuriusLibrary(
  sql: Sql = curiusSql()
): Promise<CuriusCounts> {
  const [row] = (await sql`
    SELECT
      count(*) FILTER (WHERE deleted_at IS NULL)::int AS saves,
      coalesce(sum(highlight_count) FILTER (WHERE deleted_at IS NULL), 0)::int AS highlights,
      coalesce(sum(comment_count) FILTER (WHERE deleted_at IS NULL), 0)::int AS comments,
      coalesce(sum(note_count) FILTER (WHERE deleted_at IS NULL), 0)::int AS notes,
      count(*) FILTER (WHERE deleted_at IS NULL AND highlight_count > 0)::int AS saves_with_highlights,
      count(*) FILTER (WHERE deleted_at IS NULL AND comment_count > 0)::int AS saves_with_comments,
      count(*) FILTER (WHERE deleted_at IS NULL AND note_count > 0)::int AS saves_with_notes
    FROM curius_saves
  `) as {
    saves: number;
    highlights: number;
    comments: number;
    notes: number;
    saves_with_highlights: number;
    saves_with_comments: number;
    saves_with_notes: number;
  }[];
  return {
    saves: row?.saves ?? 0,
    highlights: row?.highlights ?? 0,
    comments: row?.comments ?? 0,
    notes: row?.notes ?? 0,
    savesWithHighlights: row?.saves_with_highlights ?? 0,
    savesWithComments: row?.saves_with_comments ?? 0,
    savesWithNotes: row?.saves_with_notes ?? 0,
  };
}
