import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getDraftPath, getPostPath, IMAGES_DRAFTS_DIR } from "@/config/paths";
import { writeAtomicFile } from "@/utils/content/atomicFile";
import { publishImagePaths } from "@/utils/content/draftImages";
import {
  handlePostTransition,
  type PostTransitionTarget,
} from "@/utils/content/postTransitionRoute";
import { r2PutImage } from "@/utils/r2";

export function POST(request: NextRequest) {
  return handlePostTransition(
    request,
    {
      log: "Publish error:",
      failure: "Failed to publish post",
      exists: "Post is already published",
    },
    publishDraft
  );
}

async function publishDraft({
  slug,
}: PostTransitionTarget): Promise<NextResponse> {
  const publishedPath = getPostPath(slug);
  const draftPath = getDraftPath(slug);

  // Check if already published
  if (fs.existsSync(publishedPath)) {
    return NextResponse.json(
      { error: "Post is already published" },
      { status: 400 }
    );
  }

  // Check if draft exists
  if (!fs.existsSync(draftPath)) {
    return NextResponse.json({ error: "Draft not found" }, { status: 404 });
  }

  const original = fs.readFileSync(draftPath, "utf8");
  const postContent = publishImagePaths(original);
  const postImages = fs.existsSync(IMAGES_DRAFTS_DIR)
    ? fs
        .readdirSync(IMAGES_DRAFTS_DIR)
        .filter((file) => file.startsWith(`${slug}-`))
    : [];
  const uploaded = new Map<string, { size: number; mtimeMs: number }>();

  // Keep the draft and every local photo until all uploads succeed.
  for (const imageFile of postImages) {
    const sourcePath = path.join(IMAGES_DRAFTS_DIR, imageFile);
    const { size, mtimeMs } = fs.statSync(sourcePath);
    await r2PutImage(imageFile, fs.readFileSync(sourcePath));
    uploaded.set(imageFile, { size, mtimeMs });
  }
  if (fs.readFileSync(draftPath, "utf8") !== original) {
    return NextResponse.json(
      { error: "Draft changed during publishing; retry" },
      { status: 409 }
    );
  }
  writeAtomicFile(publishedPath, postContent, { exclusive: true });
  fs.unlinkSync(draftPath);

  for (const [imageFile, snapshot] of uploaded) {
    const sourcePath = path.join(IMAGES_DRAFTS_DIR, imageFile);
    try {
      const current = fs.statSync(sourcePath);
      if (
        current.size === snapshot.size &&
        current.mtimeMs === snapshot.mtimeMs
      )
        fs.unlinkSync(sourcePath);
    } catch (error) {
      console.warn(
        "Published photo retained locally or already removed:",
        imageFile,
        error
      );
    }
  }

  return NextResponse.json({ success: true, slug });
}
