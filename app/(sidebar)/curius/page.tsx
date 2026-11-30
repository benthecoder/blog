import {
  loadCuriusReadingWeeks,
  loadCuriusSave,
  sliceReadingWeeks,
} from "@/utils/curiusLibrary";
import CuriusList from "@/components/curius/CuriusList";

export default async function CuriusPage({
  searchParams,
}: {
  searchParams: Promise<{ open?: string }>;
}) {
  const params = await searchParams;
  const openId = (params.open ?? "").trim();
  let weeks: Awaited<ReturnType<typeof loadCuriusReadingWeeks>> = [];
  let hasMore = false;
  let initialSave = null;
  let failed = false;
  try {
    const all = await loadCuriusReadingWeeks();
    const slice = sliceReadingWeeks(all, { includeId: openId || undefined });
    weeks = slice.weeks;
    hasMore = slice.hasMore;
    if (openId) initialSave = await loadCuriusSave(openId);
  } catch {
    failed = true;
  }

  return (
    <div>
      <h1 className="sr-only">curius</h1>
      {failed ? (
        <p className="text-muted">couldn&apos;t load links</p>
      ) : (
        <CuriusList
          initialWeeks={weeks}
          hasMore={hasMore}
          initialOpenId={openId}
          initialSave={initialSave}
        />
      )}
    </div>
  );
}
