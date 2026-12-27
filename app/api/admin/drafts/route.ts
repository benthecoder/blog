import { NextRequest, NextResponse } from "next/server";
import { checkAdminAuth } from "@/utils/adminAuth";
import { DRAFTS_DIR } from "@/config/paths";
import { scanMarkdownDir } from "@/utils/content/markdown";
import { postFrontmatterSchema } from "@/utils/content/schemas";
import { draftQueue } from "@/utils/adminDraftQueue";
import {
  isCloudDraftsEnabled,
  listCloudDrafts,
} from "@/utils/content/cloudDrafts";

export async function GET(request: NextRequest) {
  const authError = checkAdminAuth(request);
  if (authError) return authError;
  const bySlug = new Map(
    scanMarkdownDir(DRAFTS_DIR, postFrontmatterSchema).map(
      ({ slug, data }) => [
        slug,
        { slug, title: data.title, date: data.date, isDraft: true },
      ]
    )
  );
  if (isCloudDraftsEnabled()) {
    for (const draft of await listCloudDrafts()) {
      bySlug.set(draft.slug, {
        slug: draft.slug,
        title: draft.data.title,
        date: draft.data.date,
        isDraft: true,
      });
    }
  }
  return NextResponse.json(draftQueue(Array.from(bySlug.values())), {
    headers: { "Cache-Control": "no-store" },
  });
}
