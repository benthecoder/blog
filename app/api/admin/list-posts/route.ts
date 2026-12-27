import fs from "fs";
import path from "path";
import { readMarkdownFile } from "@/utils/content/markdown";
import { postFrontmatterSchema } from "@/utils/content/schemas";
import { NextRequest, NextResponse } from "next/server";
import { checkAdminAuth } from "@/utils/adminAuth";
import { POSTS_DIR, DRAFTS_DIR } from "@/config/paths";
import {
  isCloudDraftsEnabled,
  listCloudDrafts,
} from "@/utils/content/cloudDrafts";

const dateCache = new Map<string, { mtimeMs: number; timestamp: number }>();

export async function GET(request: NextRequest) {
  const authError = checkAdminAuth(request);
  if (authError) return authError;
  try {
    const publishedFiles = fs.existsSync(POSTS_DIR)
      ? fs.readdirSync(POSTS_DIR).filter((file) => file.endsWith(".md"))
      : [];

    const draftFiles = fs.existsSync(DRAFTS_DIR)
      ? fs.readdirSync(DRAFTS_DIR).filter((file) => file.endsWith(".md"))
      : [];

    const getPostDate = (filePath: string) => {
      try {
        // Only the date is needed, so reparse a file only after it changes.
        const mtimeMs = fs.statSync(filePath).mtimeMs;
        const cached = dateCache.get(filePath);
        if (cached?.mtimeMs === mtimeMs) return cached.timestamp;
        const { data } = readMarkdownFile(filePath, postFrontmatterSchema);
        const timestamp = new Date(data.date).getTime();
        dateCache.set(filePath, { mtimeMs, timestamp });
        return timestamp;
      } catch {
        return 0;
      }
    };

    const cloudPosts = isCloudDraftsEnabled()
      ? (await listCloudDrafts()).map((draft) => ({
          slug: draft.slug,
          timestamp: new Date(draft.data.date).getTime() || 0,
        }))
      : [];

    const allPosts = [
      ...publishedFiles.map((f) => ({
        slug: f.replace(".md", ""),
        timestamp: getPostDate(path.join(POSTS_DIR, f)),
      })),
      ...draftFiles.map((f) => ({
        slug: f.replace(".md", ""),
        timestamp: getPostDate(path.join(DRAFTS_DIR, f)),
      })),
      ...cloudPosts,
    ];

    // Remove duplicates (keep the one with valid timestamp)
    const uniquePosts = Array.from(
      allPosts
        .reduce((map, post) => {
          const existing = map.get(post.slug);
          if (!existing || post.timestamp > existing.timestamp) {
            map.set(post.slug, post);
          }
          return map;
        }, new Map())
        .values()
    );

    // Sort by timestamp
    const sorted = uniquePosts
      .filter((p) => p.timestamp > 0)
      .sort((a, b) => a.timestamp - b.timestamp)
      .map((p) => p.slug);

    return NextResponse.json(sorted);
  } catch (error) {
    console.error("List posts error:", error);
    return NextResponse.json(
      { error: "Failed to list posts" },
      { status: 500 }
    );
  }
}
