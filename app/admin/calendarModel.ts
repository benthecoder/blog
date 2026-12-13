import type { PostMetadata } from "@/types/post";

export type CalendarPost = Pick<PostMetadata, "slug" | "title" | "date"> & {
  isDraft: boolean;
};

export type MonthKey = {
  year: number;
  month: number;
};

export type DraftMonthSummary = {
  key: string;
  year: number;
  month: number;
  label: string;
  count: number;
};

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const SHORT_MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export const CALENDAR_CELL_COUNT = 42;

export function monthName(month: number): string {
  return MONTH_NAMES[month] ?? "";
}

export function formatMonthParam(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

export function parseMonthParam(
  param: string | null,
  fallback: Date
): MonthKey {
  if (param) {
    const match = /^(\d{4})-(\d{2})$/.exec(param);
    if (match) {
      const year = Number(match[1]);
      const monthNumber = Number(match[2]);
      if (monthNumber >= 1 && monthNumber <= 12) {
        return { year, month: monthNumber - 1 };
      }
    }
  }
  return { year: fallback.getFullYear(), month: fallback.getMonth() };
}

export function shiftMonth(
  year: number,
  month: number,
  delta: number
): MonthKey {
  const shifted = new Date(year, month + delta, 1);
  return { year: shifted.getFullYear(), month: shifted.getMonth() };
}

/**
 * Always produces a fixed 6-row (42-cell) grid so switching between
 * 5-row and 6-row months never shifts the layout height.
 */
export function buildMonthCells(
  year: number,
  month: number
): (number | null)[] {
  const startingDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < startingDayOfWeek; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(day);
  while (cells.length < CALENDAR_CELL_COUNT) cells.push(null);
  return cells;
}

export function dailySlugDateKey(slug: string): string | null {
  if (!/^\d{6}$/.test(slug)) return null;
  const day = slug.substring(0, 2);
  const mon = slug.substring(2, 4);
  const yr = slug.substring(4, 6);
  return `20${yr}-${mon}-${day}`;
}

export function indexCalendarPosts(
  posts: readonly CalendarPost[],
  currentYear: number
): {
  byDate: Map<string, CalendarPost>;
  draftMonths: DraftMonthSummary[];
  nonDailyDrafts: CalendarPost[];
} {
  const byDate = new Map<string, CalendarPost>();
  const nonDailyDrafts: CalendarPost[] = [];

  for (const post of posts) {
    const dateKey = dailySlugDateKey(post.slug);
    if (!dateKey) {
      if (post.isDraft) nonDailyDrafts.push(post);
      continue;
    }
    const existing = byDate.get(dateKey);
    if (!existing || post.isDraft || !existing.isDraft) {
      byDate.set(dateKey, post);
    }
  }

  const countsByMonth = new Map<string, number>();
  for (const [dateKey, post] of byDate.entries()) {
    if (!post.isDraft) continue;
    const monthKey = dateKey.slice(0, 7);
    countsByMonth.set(monthKey, (countsByMonth.get(monthKey) ?? 0) + 1);
  }

  const draftMonths: DraftMonthSummary[] = [...countsByMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, count]) => {
      const year = Number(key.slice(0, 4));
      const month = Number(key.slice(5, 7)) - 1;
      const short = SHORT_MONTH_NAMES[month] ?? key;
      const label = year === currentYear ? short : `${short} ${year}`;
      return { key, year, month, label, count };
    });

  nonDailyDrafts.sort(
    (a, b) =>
      (Date.parse(a.date) || 0) - (Date.parse(b.date) || 0) ||
      a.slug.localeCompare(b.slug)
  );

  return { byDate, draftMonths, nonDailyDrafts };
}
