import fs from "fs";
import { readMarkdownFile } from "@/utils/content/markdown";
import { postFrontmatterSchema } from "@/utils/content/schemas";
import { nextPostDay, nextDayHref } from "@/utils/adminNextDay";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { checkAdminAuth } from "@/utils/adminAuth";
import {
  getDraftPath,
  getPostPath,
  IMAGES_DIR,
  IMAGES_DRAFTS_DIR,
  isSafeSlug,
} from "@/config/paths";
import {
  deleteCloudDraft,
  getCloudDraft,
  isCloudDraftsEnabled,
} from "@/utils/content/cloudDrafts";

export async function DELETE(request: NextRequest) {
  const authError = checkAdminAuth(request);
  if (authError) return authError;
  try {
    const { searchParams } = new URL(request.url);
    const slug = searchParams.get("slug");

    if (!slug) {
      return NextResponse.json({ error: "No slug provided" }, { status: 400 });
    }

    // Security: prevent path traversal
    if (!isSafeSlug(slug)) {
      return NextResponse.json({ error: "Invalid slug" }, { status: 400 });
    }

    // Check both drafts and published folders
    const draftPath = getDraftPath(slug);
    const publishedPath = getPostPath(slug);

    if (isCloudDraftsEnabled()) {
      const cloud = await getCloudDraft(slug);
      if (!cloud) {
        if (fs.existsSync(draftPath) || fs.existsSync(publishedPath)) {
          return NextResponse.json(
            {
              error:
                "Only cloud drafts can be deleted on the live site; delete committed posts locally.",
            },
            { status: 400 }
          );
        }
        return NextResponse.json({ error: "Post not found" }, { status: 404 });
      }
      const nextDay = nextPostDay(slug, cloud.data.date);
      await deleteCloudDraft(slug);
      const nextExists = Boolean(
        nextDay &&
        ((await getCloudDraft(nextDay.slug)) ||
          fs.existsSync(getDraftPath(nextDay.slug)) ||
          fs.existsSync(getPostPath(nextDay.slug)))
      );
      return NextResponse.json({
        success: true,
        deletedFrom: "cloud",
        imagesDeleted: 0,
        nextHref: nextDayHref(nextDay, nextExists),
      });
    }

    const fileToDelete = fs.existsSync(draftPath) ? draftPath : publishedPath;
    const nextDay = fs.existsSync(fileToDelete)
      ? nextPostDay(
          slug,
          readMarkdownFile(fileToDelete, postFrontmatterSchema).data.date
        )
      : null;

    let deleted = false;
    let deletedFrom = "";

    if (fs.existsSync(draftPath)) {
      fs.unlinkSync(draftPath);
      deleted = true;
      deletedFrom = "drafts";
    } else if (fs.existsSync(publishedPath)) {
      fs.unlinkSync(publishedPath);
      deleted = true;
      deletedFrom = "published";
    }

    if (!deleted) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }

    // Also delete associated images if they exist
    const imagesDir = deletedFrom === "drafts" ? IMAGES_DRAFTS_DIR : IMAGES_DIR;

    let imagesDeleted = 0;
    if (fs.existsSync(imagesDir)) {
      const files = fs.readdirSync(imagesDir);
      const postImages = files.filter((file) => file.startsWith(`${slug}-`));

      postImages.forEach((file) => {
        const filePath = path.join(imagesDir, file);
        try {
          fs.unlinkSync(filePath);
          imagesDeleted++;
        } catch (error) {
          console.error(
            "Image cleanup after deleting post failed:",
            file,
            error
          );
        }
      });
    }

    return NextResponse.json({
      success: true,
      deletedFrom,
      imagesDeleted,
      nextHref: nextDayHref(
        nextDay,
        Boolean(
          nextDay &&
          (fs.existsSync(getDraftPath(nextDay.slug)) ||
            fs.existsSync(getPostPath(nextDay.slug)))
        )
      ),
    });
  } catch (error) {
    console.error("Delete error:", error);
    return NextResponse.json(
      { error: "Failed to delete post" },
      { status: 500 }
    );
  }
}
