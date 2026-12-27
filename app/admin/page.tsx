import { getPostMetadata } from "@/utils/content/posts";
import {
  isCloudDraftsEnabled,
  listCloudDrafts,
} from "@/utils/content/cloudDrafts";
import CalendarView from "./CalendarView";
import { Suspense } from "react";
import AdminNavigation from "@/components/admin/AdminNavigation";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  // PostMetadata links every post to its prev/next, so serializing it whole
  // ships the calendar a multi-megabyte payload. It only needs these four.
  const bySlug = new Map(
    getPostMetadata({ includeDrafts: true }).map(
      ({ slug, title, date, isDraft }) => [
        slug,
        { slug, title, date, isDraft: Boolean(isDraft) },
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

  const posts = Array.from(bySlug.values());

  return (
    <div className="min-h-dvh px-4 py-8 sm:px-8 sm:py-10 bg-surface">
      <div className="mx-auto w-full max-w-6xl">
        <AdminNavigation section="posts" />
        <Suspense fallback={null}>
          <CalendarView posts={posts} />
        </Suspense>
      </div>
    </div>
  );
}
