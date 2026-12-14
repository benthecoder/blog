import { notFound } from "next/navigation";
import { getWikiEditorPage, WikiEditError } from "@/utils/content/wikiAdmin";
import { getWikiTemplates } from "@/utils/content/wikiTemplates";
import { WikiEditor } from "./WikiEditor";

export default async function AdminWikiEditPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const isNew = slug === "new";
  let initialPage = null;

  if (!isNew) {
    try {
      initialPage = getWikiEditorPage(slug);
    } catch (error) {
      if (error instanceof WikiEditError && error.status === 404) notFound();
      throw error;
    }
  }

  return (
    <div className="min-h-dvh bg-surface px-4 py-8 sm:px-8 sm:py-10">
      <div className="mx-auto w-full max-w-3xl">
        <WikiEditor
          initialPage={initialPage}
          templates={getWikiTemplates()}
          isNew={isNew}
        />
      </div>
    </div>
  );
}
