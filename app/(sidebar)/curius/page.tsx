import { loadCuriusSave, searchCuriusLibrary } from "@/utils/curiusLibrary";
import CuriusSearch from "@/components/curius/CuriusSearch";

export default async function CuriusPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tag?: string; open?: string }>;
}) {
  const params = await searchParams;
  const query = (params.q ?? "").trim();
  const tag = (params.tag ?? "").trim();
  const openId = (params.open ?? "").trim();
  let hits: Awaited<ReturnType<typeof searchCuriusLibrary>>["hits"] = [];
  let tags: Awaited<ReturnType<typeof searchCuriusLibrary>>["tags"] = [];
  let initialSave = null;
  let failed = false;
  try {
    const result = await searchCuriusLibrary(query, tag, 30);
    hits = result.hits;
    tags = result.tags;
    if (openId) initialSave = await loadCuriusSave(openId);
  } catch {
    failed = true;
  }

  return (
    <div>
      <h1 className="sr-only">curius</h1>
      <p className="mb-8">
        stay{" "}
        <a
          href="https://curius.app/benedict-neo"
          className="text-accent hover:text-ink-soft dark:hover:text-chalk-muted transition-colors"
        >
          curius
        </a>
      </p>
      {failed ? (
        <p className="text-muted">couldn&apos;t load links</p>
      ) : (
        <CuriusSearch
          initialQuery={query}
          initialTag={tag}
          initialHits={hits}
          initialOpenId={openId}
          initialSave={initialSave}
          tags={tags}
        />
      )}
    </div>
  );
}
