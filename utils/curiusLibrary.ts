import { unstable_cache } from "next/cache";
import {
  loadCuriusRecordsFromDb,
  loadCuriusSaveFromDb,
  loadLatestThoughtsByUrl,
  loadThoughtsInRange,
} from "@/utils/curiusDb";
import { normalizeUrl } from "@/utils/curiusParse";
import { CURIUS_FIXTURE, curiusFixtureEnabled } from "@/utils/curiusFixture";
import { nextIssueNumber } from "@/utils/digest/collect";
import {
  assembleSundayDraft,
  sundayDraftMarkdown,
  type SundayDraftBody,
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
  matchCuriusRecordByUrl,
  searchCuriusRecords,
  type CuriusHit,
  type CuriusSave,
  type CuriusSearchResult,
} from "@/utils/curiusSearch";

const loadCachedRecords = unstable_cache(
  async () =>
    curiusFixtureEnabled() ? CURIUS_FIXTURE : loadCuriusRecordsFromDb(),
  [
    "curius-library-db-v1",
    // Keep sample saves cached by a fixture run out of normal dev.
    curiusFixtureEnabled() ? "fixture" : "db",
  ],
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

export async function matchCuriusLibraryByUrl(
  url: string
): Promise<CuriusHit | null> {
  if (!url.trim()) return null;
  const records = await loadCachedRecords();
  return matchCuriusRecordByUrl(records, url);
}

export async function loadCuriusSave(id: string): Promise<CuriusSave | null> {
  if (!id.trim()) return null;
  if (curiusFixtureEnabled()) {
    return CURIUS_FIXTURE.find((save) => save.id === id.trim()) ?? null;
  }
  return loadCuriusSaveFromDb(id.trim());
}

function toReadingLink(record: CuriusSave): ReadingLink {
  return {
    id: record.id,
    title: record.title,
    url: record.url,
    host: record.host,
    createdAt: record.createdAt,
    highlightCount: record.highlights.filter(Boolean).length,
  };
}

export async function loadCuriusReadingWeeks(
  now: Date = new Date()
): Promise<ReadingWeek[]> {
  const records = await loadCachedRecords();
  const links = records.map(toReadingLink);
  try {
    const thoughts = await loadLatestThoughtsByUrl();
    for (const link of links) {
      const key = normalizeUrl(link.url);
      const thought = key ? thoughts.get(key) : undefined;
      if (thought) link.thought = thought;
    }
  } catch {
    // The list still works if thoughts cannot be loaded.
  }
  return groupReadingWeeks(links, now);
}

export function sliceReadingWeeks(
  weeks: ReadingWeek[],
  options: {
    before?: string | undefined;
    limit?: number | undefined;
    includeId?: string | undefined;
  } = {}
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
  links: SundayDraftBody["links"];
  markdown: string;
};

export async function loadSundayDraft(
  weekId: string
): Promise<SundayDraft | null> {
  if (!parseWeekId(weekId)) return null;
  const bounds = weekBounds(weekId);
  if (!bounds) return null;
  const thoughts = await loadThoughtsInRange(bounds.start, bounds.end);
  const assembled = assembleSundayDraft(thoughts);
  return {
    weekId,
    label: weekLabel(weekId),
    issue: nextIssueNumber(),
    links: assembled.links,
    markdown: sundayDraftMarkdown(assembled),
  };
}

export { currentWeekId };
