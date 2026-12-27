import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as publishPost } from "@/app/api/admin/publish-post/route";
import { ADMIN_COOKIE, sessionToken } from "@/utils/adminAuth";
import {
  deleteCloudDraft,
  getCloudDraft,
  isCloudDraftsEnabled,
  listCloudDrafts,
  resetCloudDraftsTableCache,
  upsertCloudDraft,
  type CloudDraftSql,
} from "@/utils/content/cloudDrafts";

const SECRET = "cloud-drafts-test-secret";

type StoredRow = {
  slug: string;
  frontmatter: unknown;
  content: string;
  updated_at: string;
};

/** Minimal in-memory tagged-template SQL runner for admin_drafts queries. */
function memorySql(): CloudDraftSql {
  const rows = new Map<string, StoredRow>();
  const runner = async (
    strings: TemplateStringsArray,
    ...values: unknown[]
  ) => {
    const query = strings.join("?").replace(/\s+/g, " ").trim();
    if (query.startsWith("CREATE TABLE")) return [];
    if (
      query.startsWith(
        "SELECT slug, frontmatter, content, updated_at FROM admin_drafts ORDER BY"
      )
    ) {
      return Array.from(rows.values()).reverse();
    }
    if (
      query.startsWith(
        "SELECT slug, frontmatter, content, updated_at FROM admin_drafts WHERE slug ="
      )
    ) {
      const hit = rows.get(String(values[0]));
      return hit ? [hit] : [];
    }
    if (query.startsWith("INSERT INTO admin_drafts")) {
      const slug = String(values[0]);
      const row: StoredRow = {
        slug,
        frontmatter: JSON.parse(String(values[1])),
        content: String(values[2]),
        updated_at: new Date().toISOString(),
      };
      rows.set(slug, row);
      return [row];
    }
    if (query.startsWith("DELETE FROM admin_drafts")) {
      const slug = String(values[0]);
      const existed = rows.delete(slug);
      return existed ? [{ slug }] : [];
    }
    throw new Error(`Unexpected query: ${query}`);
  };
  return runner as unknown as CloudDraftSql;
}

afterEach(() => {
  resetCloudDraftsTableCache();
  vi.unstubAllEnvs();
});

describe("cloudDrafts storage", () => {
  it("enables cloud drafts only in production", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(isCloudDraftsEnabled()).toBe(false);
    vi.stubEnv("NODE_ENV", "production");
    expect(isCloudDraftsEnabled()).toBe(true);
  });

  it("upserts, reads, lists, and deletes drafts while preserving frontmatter", async () => {
    const sql = memorySql();

    await upsertCloudDraft(
      "261226",
      {
        title: "from another laptop",
        date: "Dec 26, 2026",
        tags: "writing, identity",
        format: "essay",
        locations: ["Miami"],
      },
      "hello from anywhere",
      sql
    );

    const loaded = await getCloudDraft("261226", sql);
    expect(loaded).toMatchObject({
      slug: "261226",
      data: {
        title: "from another laptop",
        date: "Dec 26, 2026",
        tags: "writing, identity",
        format: "essay",
        locations: ["Miami"],
      },
      content: "hello from anywhere",
    });

    const list = await listCloudDrafts(sql);
    expect(list.map((d) => d.slug)).toEqual(["261226"]);

    expect(await deleteCloudDraft("261226", sql)).toBe(true);
    expect(await deleteCloudDraft("261226", sql)).toBe(false);
    expect(await getCloudDraft("261226", sql)).toBeNull();
  });

  it("rejects invalid frontmatter dates before writing", async () => {
    const sql = memorySql();
    await expect(
      upsertCloudDraft(
        "bad-date",
        { title: "oops", date: "not a real date" },
        "body",
        sql
      )
    ).rejects.toThrow();
    expect(await getCloudDraft("bad-date", sql)).toBeNull();
  });
});

describe("production publish guard", () => {
  it("blocks publishing from production with a clear pull instruction", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_SECRET", SECRET);
    const req = new NextRequest("https://bneo.xyz/api/admin/publish-post", {
      method: "POST",
      headers: { Cookie: `${ADMIN_COOKIE}=${sessionToken(SECRET)}` },
      body: JSON.stringify({ slug: "261226" }),
    });
    const res = await publishPost(req);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("pnpm drafts:pull");
  });
});
