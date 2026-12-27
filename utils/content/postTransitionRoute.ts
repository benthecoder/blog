import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkAdminAuth } from "@/utils/adminAuth";
import { isSafeSlug } from "@/config/paths";
import { acquirePostTransition } from "@/utils/content/postTransition";
import { isCloudDraftsEnabled } from "@/utils/content/cloudDrafts";

const postTransitionBodySchema = z.object({
  slug: z.string().optional(),
});

export type PostTransitionTarget = {
  slug: string;
};

type PostTransitionLabels = {
  /** Prefix for the server log, e.g. "Publish error:". */
  log: string;
  /** Body of the 500 answer. */
  failure: string;
  /** Body of the 409 answer when the destination appeared mid-transition. */
  exists: string;
};

const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

/**
 * The shared shell of publish and unpublish: admin auth, body and slug
 * validation, the per-slug transition lock, and error mapping. `transition`
 * runs only with a safe slug while holding the lock, and the lock is released
 * after it settles however it ends.
 */
export async function handlePostTransition(
  request: NextRequest,
  labels: PostTransitionLabels,
  transition: (target: PostTransitionTarget) => Promise<NextResponse>
): Promise<NextResponse> {
  const authError = checkAdminAuth(request);
  if (authError) return authError;
  if (isCloudDraftsEnabled()) {
    return fail(
      "Publishing happens locally — run pnpm drafts:pull to sync cloud drafts first",
      400
    );
  }

  const body = postTransitionBodySchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!body.success) return fail("Invalid slug", 400);
  const slug = body.data.slug;
  if (!slug) return fail("Slug required", 400);
  if (!isSafeSlug(slug)) return fail("Invalid slug", 400);

  const release = acquirePostTransition(slug);
  if (!release) return fail("Post transition already in progress", 409);
  try {
    return await transition({ slug });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      return fail(labels.exists, 409);
    }
    console.error(labels.log, error);
    return fail(labels.failure, 500);
  } finally {
    release();
  }
}
