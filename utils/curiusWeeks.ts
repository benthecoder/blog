const CURIUS_TZ = "America/Chicago";

const WEEKDAYS: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

export type CivilDate = { year: number; month: number; day: number };

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function part(
  parts: Intl.DateTimeFormatPart[],
  type: Intl.DateTimeFormatPartTypes
): string {
  return parts.find((item) => item.type === type)?.value ?? "";
}

/** Calendar date and weekday in Chicago for an instant. */
export function civilDate(
  instant: Date,
  timeZone = CURIUS_TZ
): CivilDate & { weekday: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(instant);
  const weekday = WEEKDAYS[part(parts, "weekday")] ?? 0;
  return {
    year: Number(part(parts, "year")),
    month: Number(part(parts, "month")),
    day: Number(part(parts, "day")),
    weekday,
  };
}

function shiftCivil(date: CivilDate, days: number): CivilDate {
  const utc = new Date(
    Date.UTC(date.year, date.month - 1, date.day + days, 12)
  );
  return {
    year: utc.getUTCFullYear(),
    month: utc.getUTCMonth() + 1,
    day: utc.getUTCDate(),
  };
}

export function weekIdOf(date: CivilDate & { weekday: number }): string {
  const offset = date.weekday === 0 ? -6 : 1 - date.weekday;
  const monday = shiftCivil(date, offset);
  return `${monday.year}-${pad(monday.month)}-${pad(monday.day)}`;
}

export function parseWeekId(weekId: string): CivilDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(weekId.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day, 12));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  // A week id is the Monday that starts it.
  if (probe.getUTCDay() !== 1) return null;
  return { year, month, day };
}

export function weekLabel(
  weekId: string,
  now: Date = new Date(),
  timeZone = CURIUS_TZ
): string {
  const monday = parseWeekId(weekId);
  if (!monday) return weekId;
  const currentYear = civilDate(now, timeZone).year;
  const month = MONTHS[monday.month - 1] ?? "";
  const year = monday.year === currentYear ? "" : ` ${monday.year}`;
  return `week of ${month} ${monday.day}${year}`;
}

export function currentWeekId(
  now: Date = new Date(),
  timeZone = CURIUS_TZ
): string {
  return weekIdOf(civilDate(now, timeZone));
}

/** Start of this Monday and the following Monday, as instants in the zone. */
export function weekBounds(
  weekId: string,
  timeZone = CURIUS_TZ
): { start: Date; end: Date } | null {
  const monday = parseWeekId(weekId);
  if (!monday) return null;
  const next = shiftCivil(monday, 7);
  const start = zoneMidnight(monday, timeZone);
  const end = zoneMidnight(next, timeZone);
  if (!start || !end) return null;
  return { start, end };
}

function zoneMidnight(date: CivilDate, timeZone: string): Date | null {
  const start = Date.UTC(date.year, date.month - 1, date.day) - 14 * 3_600_000;
  for (let ms = start; ms <= start + 40 * 3_600_000; ms += 60_000) {
    const instant = new Date(ms);
    const civil = civilDate(instant, timeZone);
    if (
      civil.year !== date.year ||
      civil.month !== date.month ||
      civil.day !== date.day
    ) {
      continue;
    }
    const prev = civilDate(new Date(ms - 60_000), timeZone);
    if (
      prev.day !== civil.day ||
      prev.month !== civil.month ||
      prev.year !== civil.year
    ) {
      return instant;
    }
  }
  return null;
}

type ReadingThought = {
  id: number;
  content: string;
};

export type ReadingLink = {
  id: string;
  title: string;
  url: string;
  host: string;
  createdAt: string;
  highlightCount: number;
  thought?: ReadingThought;
};

export type ReadingWeek = {
  id: string;
  label: string;
  links: ReadingLink[];
};

export function groupReadingWeeks(
  links: ReadingLink[],
  now: Date = new Date(),
  timeZone = CURIUS_TZ
): ReadingWeek[] {
  const weeks = new Map<string, ReadingLink[]>();
  const order: string[] = [];
  for (const link of links) {
    const id = weekIdOf(civilDate(new Date(link.createdAt), timeZone));
    const list = weeks.get(id);
    if (list) list.push(link);
    else {
      weeks.set(id, [link]);
      order.push(id);
    }
  }
  return order.map((id) => ({
    id,
    label: weekLabel(id, now, timeZone),
    links: weeks.get(id) ?? [],
  }));
}

export const INITIAL_WEEK_COUNT = 8;
