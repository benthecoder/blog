import { unstable_cache } from "next/cache";
import {
  loadCuriusRecordsFromDb,
  loadCuriusSaveFromDb,
} from "@/utils/curiusDb";
import {
  popularTags,
  searchCuriusRecords,
  type CuriusSave,
  type CuriusSearchResult,
} from "@/utils/curiusSearch";

const loadCachedRecords = unstable_cache(
  async () => loadCuriusRecordsFromDb(),
  ["curius-library-db-v1"],
  { revalidate: 60 }
);

export async function searchCuriusLibrary(
  query: string,
  tag = "",
  limit = 30
): Promise<CuriusSearchResult> {
  const records = await loadCachedRecords();
  return {
    hits: searchCuriusRecords(records, query, tag, limit),
    tags: popularTags(records),
  };
}

export async function loadCuriusSave(id: string): Promise<CuriusSave | null> {
  if (!id.trim()) return null;
  return loadCuriusSaveFromDb(id.trim());
}
