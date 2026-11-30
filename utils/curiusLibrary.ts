import { unstable_cache } from "next/cache";
import {
  loadCuriusRecordsFromDb,
  loadCuriusSaveFromDb,
  loadLinkedThoughtsFromDb,
} from "@/utils/curiusDb";
import { nextIssueNumber } from "@/utils/digest/collect";
import { normalizeUrl } from "@/utils/curiusParse";
import {
  assembleSundayItems,
  sundayDraftMarkdown,
  type SundayItem,
} from "@/utils/curiusSunday";
import {
  currentWeekId,
  groupReadingWeeks,
  parseWeekId,
  weekBounds,
  weekLabel,
  type ReadingLink,
  INITIAL_WEEK_COUNT,
  type ReadingWeek,
} from "@/utils/curiusWeeks";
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

function toReadingLink(record: CuriusSave): ReadingLink {
  return {
    id: record.id,
    title: record.title,
    url: record.url,
    host: record.host,
    createdAt: record.createdAt,
    hasMarks:
      record.highlights.length > 0 ||
      record.notes.length > 0 ||
      record.comments.length > 0,
  };
}

export async function loadCuriusReadingWeeks(
  now: Date = new Date()
): Promise<ReadingWeek[]> {
  const records = await loadCachedRecords();
  return groupReadingWeeks(records.map(toReadingLink), now);
}

export function sliceReadingWeeks(
  weeks: ReadingWeek[],
  options: { before?: string; limit?: number; includeId?: string } = {}
): { weeks: ReadingWeek[]; hasMore: boolean } {
  const limit = options.limit ?? INITIAL_WEEK_COUNT;
  let start = 0;
  if (options.before) {
    const index = weeks.findIndex((week) => week.id === options.before);
    start = index < 0 ? weeks.length : index + 1;
  }
  let end = Math.min(weeks.length, start + limit);
  if (options.includeId) {
    const found = weeks.findIndex((week) =>
      week.links.some((link) => link.id === options.includeId)
    );
    if (found >= end) end = found + 1;
  }
  return {
    weeks: weeks.slice(start, end),
    hasMore: end < weeks.length,
  };
}

export type SundayDraft = {
  weekId: string;
  label: string;
  issue: number;
  items: SundayItem[];
  markdown: string;
};

export async function loadSundayDraft(
  weekId: string
): Promise<SundayDraft | null> {
  if (!parseWeekId(weekId)) return null;
  const bounds = weekBounds(weekId);
  if (!bounds) return null;
  const records = await loadCachedRecords();
  const saves = records.filter((record) => {
    const time = new Date(record.createdAt).getTime();
    return time >= bounds.start.getTime() && time < bounds.end.getTime();
  });
  const saveUrls = new Set(
    saves.map((save) => normalizeUrl(save.url)).filter(Boolean)
  );
  const thoughts = (await loadLinkedThoughtsFromDb()).filter((thought) => {
    const time = new Date(thought.createdAt).getTime();
    const inWeek =
      time >= bounds.start.getTime() && time < bounds.end.getTime();
    const key = normalizeUrl(thought.link);
    return inWeek || (key !== "" && saveUrls.has(key));
  });
  const items = assembleSundayItems(saves, thoughts);
  return {
    weekId,
    label: weekLabel(weekId),
    issue: nextIssueNumber(),
    items,
    markdown: sundayDraftMarkdown(items),
  };
}

export { currentWeekId };
