import {
  loadCuriusReadingWeeks,
  sliceReadingWeeks,
} from "@/utils/curiusLibrary";
import { INITIAL_WEEK_COUNT } from "@/utils/curiusWeeks";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const before = (url.searchParams.get("before") ?? "").trim();
  const all = await loadCuriusReadingWeeks();
  const { weeks, hasMore } = sliceReadingWeeks(all, {
    before: before || undefined,
    limit: INITIAL_WEEK_COUNT,
  });
  return Response.json({ weeks, hasMore });
}
