import { cache } from "react";
import fs from "fs";
import path from "path";
import { POSTS_DIR, getPostPath } from "@/config/paths";
import type { PostFormat, PostMetadata } from "@/types/post";
import {
  readMarkdownFile,
  scanMarkdownDir,
  scanMarkdownSlugs,
} from "./markdown";
import { postFrontmatterSchema } from "./schemas";
import { parseTags } from "./tags";
import { formatOf, matchesFormat } from "./formats";
import { parseLocations } from "./travel";

function calculateWordCount(content: string): number {
  const withoutBlockquotes = content
    .split("\n")
    .filter((line) => !line.trim().startsWith(">"))
    .join("\n");
  return (withoutBlockquotes.match(/\b\w+\b/gu) || []).length;
}

/** Markdown files under posts/, walked with an explicit stack (no recursion). */
export function getAllPosts(includeDrafts = false): string[] {
  const files: string[] = [];
  const pending = [POSTS_DIR];
  while (pending.length > 0) {
    const dir = pending.pop()!;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (includeDrafts || entry.name !== "drafts") pending.push(fullPath);
      } else if (entry.name.endsWith(".md")) {
        files.push(fullPath);
      }
    }
  }
  return files.sort();
}

export const getPostContent = cache(function getPostContent(slug: string) {
  return readMarkdownFile(getPostPath(slug), postFrontmatterSchema);
});

// Published files in a Vercel deployment are immutable. Keep the index across
// renders in each build/runtime worker; React cache alone only spans one render.
// Local servers and draft scans must stay fresh for the writing interface.
let deployedMetadata: PostMetadata[] | null = null;
let deployedSlugs: string[] | null = null;

const isImmutableDeployment = () =>
  process.env.NODE_ENV === "production" && process.env.VERCEL === "1";

export const getPostSlugs = cache(function getPostSlugs(): string[] {
  if (!isImmutableDeployment()) return scanMarkdownSlugs(POSTS_DIR);
  return (deployedSlugs ??= scanMarkdownSlugs(POSTS_DIR));
});

export const getPostMetadata = cache(function getPostMetadata(
  options: { includeDrafts?: boolean } = {}
): PostMetadata[] {
  const { includeDrafts = false } = options;
  const immutableDeployment = isImmutableDeployment() && !includeDrafts;
  if (immutableDeployment && deployedMetadata) return deployedMetadata;
  const dirs = includeDrafts
    ? [POSTS_DIR, path.join(POSTS_DIR, "drafts")]
    : [POSTS_DIR];

  const posts: PostMetadata[] = dirs.flatMap((dir) =>
    scanMarkdownDir(dir, postFrontmatterSchema).map(
      ({ slug, data, content }) => ({
        title: data.title,
        date: data.date,
        tags: parseTags(data.tags),
        format: formatOf(slug, data),
        locations: parseLocations(data.locations),
        placeContext: data.place_context,
        wordcount: calculateWordCount(content),
        slug,
        isDraft: dir.includes("drafts"),
        prev: null,
        next: null,
      })
    )
  );

  const postTimes = new Map(
    posts.map((post) => [post, new Date(post.date).getTime()])
  );
  posts.sort((a, b) => postTimes.get(b)! - postTimes.get(a)!);
  posts.forEach((post, i) => {
    post.prev = i < posts.length - 1 ? posts[i + 1] : null;
    post.next = i > 0 ? posts[i - 1] : null;
  });
  if (immutableDeployment) deployedMetadata = posts;
  return posts;
});

export function getPostsByFormat(format: PostFormat): PostMetadata[] {
  return getPostMetadata().filter((post) => matchesFormat(post, format));
}
