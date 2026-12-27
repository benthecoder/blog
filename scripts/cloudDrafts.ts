/**
 * Sync cloud drafts between Neon Postgres (`admin_drafts`) and local
 * `posts/drafts/*.md`.
 *
 *   pnpm drafts:pull              # write all cloud drafts into posts/drafts/
 *   pnpm drafts:pull -- --clear   # ...and remove pulled rows from Neon
 *   pnpm drafts:push 281026       # push posts/drafts/281026.md to Neon
 */
import fs from "node:fs";
import { getDraftPath, isSafeSlug } from "@/config/paths";
import {
  deleteCloudDraft,
  listCloudDrafts,
  upsertCloudDraft,
} from "@/utils/content/cloudDrafts";
import { readMarkdownFile, writeMarkdownFile } from "@/utils/content/markdown";
import { postFrontmatterSchema } from "@/utils/content/schemas";
import { loadEnvFiles } from "./lib/env";

async function pull(clear: boolean) {
  const drafts = await listCloudDrafts();
  if (drafts.length === 0) {
    console.log("No cloud drafts in Neon.");
    return;
  }

  for (const draft of drafts) {
    const slug: string = draft.slug;
    if (!isSafeSlug(slug)) {
      console.warn(`Skipping unsafe slug: ${String(slug)}`);
      continue;
    }
    const target = getDraftPath(draft.slug);
    const existed = fs.existsSync(target);
    writeMarkdownFile(target, draft.data, draft.content);
    if (clear) await deleteCloudDraft(draft.slug);
    console.log(
      `${existed ? "updated" : "created"} posts/drafts/${draft.slug}.md${clear ? " (cleared from cloud)" : ""}`
    );
  }
}

async function push(slugs: string[]) {
  if (slugs.length === 0) {
    console.error("Usage: pnpm drafts:push <slug> [slug...]");
    process.exit(1);
  }
  for (const raw of slugs) {
    const slug = raw.replace(/\.md$/, "");
    if (!isSafeSlug(slug)) {
      console.error(`Invalid slug: ${raw}`);
      process.exit(1);
    }
    const filePath = getDraftPath(slug);
    if (!fs.existsSync(filePath)) {
      console.error(`Draft not found: posts/drafts/${slug}.md`);
      process.exit(1);
    }
    const { data, content } = readMarkdownFile(filePath, postFrontmatterSchema);
    await upsertCloudDraft(slug, data, content);
    console.log(`pushed posts/drafts/${slug}.md -> Neon admin_drafts`);
  }
}

async function main() {
  loadEnvFiles([".env.local", ".env"]);
  const [command, ...rest] = process.argv.slice(2);
  if (command === "pull") {
    await pull(rest.includes("--clear"));
    return;
  }
  if (command === "push") {
    await push(rest.filter((arg) => !arg.startsWith("--")));
    return;
  }
  console.error("Usage: tsx scripts/cloudDrafts.ts <pull|push> [args]");
  process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
