// Invariants the whole site quietly depends on, checked against the real
// archive. Each one turns a silent production failure (an empty blog, a post
// dated next year, a broken prev/next chain) into a red CI run.
import path from "path";
import { describe, expect, it } from "vitest";
import { POSTS_DIR, RECIPES_DIR } from "@/config/paths";
import { PLACE_DEFINITIONS } from "@/config/travel";
import { postDateISO } from "@/utils/dateUtils";
import { scanMarkdownDir, scanMarkdownSlugs } from "./markdown";
import { getPostMetadata, getPostSlugs } from "./posts";
import { getRecipeMetadata } from "./recipes";
import { postFrontmatterSchema } from "./schemas";

// 1,085 posts in Nov 2026. A floor well below that catches a broken checkout
// or a wrong cwd without failing when a post is unpublished.
const POST_COUNT_MIN = 1_000;
const FUTURE_DAYS_MAX = 1;

describe("content invariants", () => {
  it("publishes at least POST_COUNT_MIN posts", () => {
    expect(getPostSlugs().length).toBeGreaterThanOrEqual(POST_COUNT_MIN);
    expect(getPostMetadata().length).toBe(getPostSlugs().length);
    expect(getRecipeMetadata().length).toBeGreaterThan(0);
  });

  it("gives every post a slug unique even on a case-insensitive disk", () => {
    const slugs = getPostSlugs();
    const lowered = new Set(slugs.map((slug) => slug.toLowerCase()));
    expect(lowered.size).toBe(slugs.length);
  });

  it("dates no published post in the future", () => {
    const latestMs = Date.now() + FUTURE_DAYS_MAX * 24 * 60 * 60 * 1000;
    const future = getPostMetadata()
      .filter((post) => Date.parse(postDateISO(post.date) ?? "") > latestMs)
      .map((post) => `${post.slug}: ${post.date}`);
    expect(future).toEqual([]);
  });

  it("links prev and next as one consistent newest-first chain", () => {
    const posts = getPostMetadata();
    expect(posts[0]?.next).toBeNull();
    expect(posts.at(-1)?.prev).toBeNull();
    for (const [index, post] of posts.entries()) {
      if (post.prev) expect(post.prev).toBe(posts[index + 1]);
      if (post.next) expect(post.next).toBe(posts[index - 1]);
      if (index > 0) {
        const newer = posts[index - 1]!;
        expect(Date.parse(newer.date)).toBeGreaterThanOrEqual(
          Date.parse(post.date)
        );
      }
    }
  });

  it("gives every place name exactly one place", () => {
    const owners = new Map<string, string>();
    for (const place of PLACE_DEFINITIONS) {
      for (const name of [place.label, ...(place.aliases ?? [])]) {
        const key = name.trim().toLowerCase();
        expect(owners.get(key) ?? place.id).toBe(place.id);
        owners.set(key, place.id);
      }
    }
  });

  it("returns an empty list only for optional directories", () => {
    const missing = path.join(POSTS_DIR, "..", "does-not-exist");
    expect(scanMarkdownSlugs(missing)).toEqual([]);
    expect(scanMarkdownDir(missing, postFrontmatterSchema)).toEqual([]);
    expect(scanMarkdownSlugs(POSTS_DIR).length).toBeGreaterThan(0);
    expect(scanMarkdownSlugs(RECIPES_DIR).length).toBeGreaterThan(0);
  });
});
