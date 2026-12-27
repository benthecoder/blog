import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import {
  postFrontmatterSchema,
  type PostFrontmatter,
} from "@/utils/content/schemas";

const TIMEOUT_MS = 15_000;

export type CloudDraftSql = NeonQueryFunction<false, false>;

export type CloudDraft = {
  slug: string;
  data: PostFrontmatter;
  content: string;
  updatedAt: string;
};

type CloudDraftRow = {
  slug: string;
  frontmatter: unknown;
  content: string;
  updated_at: Date | string;
};

let tableEnsured = false;

/**
 * Production runs on Vercel's read-only filesystem, so admin drafts live in
 * Neon Postgres there while local dev continues writing to `posts/drafts/`.
 */
export function isCloudDraftsEnabled(): boolean {
  return process.env.NODE_ENV === "production";
}

function cloudDraftsSql(): CloudDraftSql {
  const url = process.env.POSTGRES_URL;
  if (!url) throw new Error("POSTGRES_URL is required for cloud drafts");
  return neon(url, {
    fetchOptions: { signal: AbortSignal.timeout(TIMEOUT_MS) },
  });
}

async function ensureCloudDraftsTable(
  sql: CloudDraftSql = cloudDraftsSql()
): Promise<void> {
  if (tableEnsured) return;
  await sql`
    CREATE TABLE IF NOT EXISTS admin_drafts (
      slug text PRIMARY KEY,
      frontmatter jsonb NOT NULL,
      content text NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `;
  tableEnsured = true;
}

/** Reset the per-process table check (for tests). */
export function resetCloudDraftsTableCache(): void {
  tableEnsured = false;
}

function asIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function parseRow(row: CloudDraftRow): CloudDraft {
  const parsed = postFrontmatterSchema.safeParse(row.frontmatter);
  if (!parsed.success) {
    throw new Error(
      `Invalid frontmatter in admin_drafts for slug "${row.slug}"`
    );
  }
  return {
    slug: row.slug,
    data: parsed.data,
    content: row.content,
    updatedAt: asIso(row.updated_at),
  };
}

export async function listCloudDrafts(
  sql?: CloudDraftSql
): Promise<CloudDraft[]> {
  const db = sql ?? cloudDraftsSql();
  await ensureCloudDraftsTable(db);
  const rows = (await db`
    SELECT slug, frontmatter, content, updated_at
    FROM admin_drafts
    ORDER BY updated_at DESC
  `) as CloudDraftRow[];
  return rows.map(parseRow);
}

export async function getCloudDraft(
  slug: string,
  sql?: CloudDraftSql
): Promise<CloudDraft | null> {
  const db = sql ?? cloudDraftsSql();
  await ensureCloudDraftsTable(db);
  const rows = (await db`
    SELECT slug, frontmatter, content, updated_at
    FROM admin_drafts
    WHERE slug = ${slug}
    LIMIT 1
  `) as CloudDraftRow[];
  return rows[0] ? parseRow(rows[0]) : null;
}

export async function upsertCloudDraft(
  slug: string,
  data: PostFrontmatter,
  content: string,
  sql?: CloudDraftSql
): Promise<CloudDraft> {
  const validated = postFrontmatterSchema.parse(data);
  const db = sql ?? cloudDraftsSql();
  await ensureCloudDraftsTable(db);
  const [row] = (await db`
    INSERT INTO admin_drafts (slug, frontmatter, content, updated_at)
    VALUES (${slug}, ${JSON.stringify(validated)}::jsonb, ${content}, now())
    ON CONFLICT (slug) DO UPDATE SET
      frontmatter = EXCLUDED.frontmatter,
      content = EXCLUDED.content,
      updated_at = now()
    RETURNING slug, frontmatter, content, updated_at
  `) as CloudDraftRow[];
  if (!row) {
    throw new Error(`Upsert returned no row for slug "${slug}"`);
  }
  return parseRow(row);
}

export async function deleteCloudDraft(
  slug: string,
  sql?: CloudDraftSql
): Promise<boolean> {
  const db = sql ?? cloudDraftsSql();
  await ensureCloudDraftsTable(db);
  const rows = (await db`
    DELETE FROM admin_drafts
    WHERE slug = ${slug}
    RETURNING slug
  `) as { slug: string }[];
  return rows.length > 0;
}
