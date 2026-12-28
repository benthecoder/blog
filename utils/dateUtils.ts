const MONTH_MAP: { [key: string]: number } = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function parseMonthName(dateStr: string): Date | null {
  const match = dateStr.match(/([A-Za-z]+)\s+(\d{1,2})(?:,?\s+)?(\d{4})/);
  if (!match) return null;
  const [, month, day, year] = match;
  const monthIndex = MONTH_MAP[month.toLowerCase()];
  if (monthIndex === undefined) return null;
  const date = new Date(parseInt(year), monthIndex, parseInt(day));
  return isNaN(date.getTime()) ? null : date;
}

export function extractPostDate(
  filePath: string,
  frontmatter: { date?: string } | null
): Date {
  const date = frontmatter?.date;
  if (date) {
    // Date-only ISO strings parse as UTC midnight; keep them local like the
    // other formats so toISODateString round-trips in any timezone.
    const iso = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) {
      const local = new Date(+iso[1], +iso[2] - 1, +iso[3]);
      if (!isNaN(local.getTime())) return local;
    }

    const direct = new Date(date);
    if (!isNaN(direct.getTime())) return direct;

    const fromName = parseMonthName(date);
    if (fromName) return fromName;

    console.warn(
      `Could not parse date '${date}' from frontmatter in ${filePath}`
    );
  }

  const filenameMatch = filePath.match(/(\d{2})(\d{2})(\d{2})\.md$/);
  if (filenameMatch) {
    const [, month, day, year] = filenameMatch;
    return new Date(parseInt(`20${year}`), parseInt(month) - 1, parseInt(day));
  }

  console.warn(`No date found for ${filePath}, using default`);
  return new Date(2020, 0, 1);
}

export function toISODateString(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Frontmatter dates carry no timezone, so read them with local getters.
// Returns undefined when unparseable.
export function postDateISO(date: string): string | undefined {
  const iso = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const local = new Date(+iso[1], +iso[2] - 1, +iso[3]);
    return toISODateString(local) === date ? date : undefined;
  }
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? undefined : toISODateString(d);
}

/**
 * A calendar day with no time and no timezone: the day as written.
 * `month` is 1-12.
 */
type CalendarDay = { year: number; month: number; day: number };

// Minimal shape of the Temporal API this module uses. TypeScript's libs do
// not declare Temporal yet, and Node 24 only exposes it behind a flag.
type PlainDateLike = CalendarDay & {
  toString(): string;
  toLocaleString(locale: string, options: Intl.DateTimeFormatOptions): string;
};
type TemporalLike = {
  PlainDate: {
    from(item: CalendarDay): PlainDateLike;
  };
};

function temporal(): TemporalLike | undefined {
  return (globalThis as { Temporal?: TemporalLike }).Temporal;
}

function isRealDay({ year, month, day }: CalendarDay): boolean {
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/**
 * Reads a date-only string as the calendar day it names, never as an
 * instant. Accepts `YYYY-MM-DD` (optionally followed by a time) and the
 * written forms frontmatter uses, like "May 27, 2023" or "Nov 12 2024".
 * Returns null when the text is not a real day.
 */
function parseCalendarDate(value: string): CalendarDay | null {
  const text = value.trim();
  let day: CalendarDay | null = null;

  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  if (iso) {
    day = { year: +iso[1]!, month: +iso[2]!, day: +iso[3]! };
  } else {
    const named = text.match(/^([A-Za-z]+)\.?\s+(\d{1,2})(?:,?\s+)(\d{4})$/);
    const monthIndex = named ? MONTH_MAP[named[1].toLowerCase()] : undefined;
    if (named && monthIndex !== undefined) {
      day = { year: +named[3], month: monthIndex + 1, day: +named[2] };
    }
  }

  return day && isRealDay(day) ? day : null;
}

function localDay(date: Date): CalendarDay {
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  };
}

const DEFAULT_DAY_FORMAT: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "long",
  day: "numeric",
};

/**
 * Formats a calendar day for display, timezone-proof: "2026-12-21" reads
 * December 21 in every timezone. Strings are read as written; a Date is read
 * by its local calendar fields. Returns "" when a string is not a day.
 *
 * Uses Temporal.PlainDate where the runtime has it, and otherwise formats a
 * UTC noon Date in UTC, which names the same calendar day.
 */
export function formatDay(
  value: string | Date,
  options: Intl.DateTimeFormatOptions = DEFAULT_DAY_FORMAT
): string {
  const day =
    typeof value === "string" ? parseCalendarDate(value) : localDay(value);
  if (!day) return "";

  const api = temporal();
  if (api) {
    return api.PlainDate.from(day).toLocaleString("en-US", options);
  }
  return new Date(
    Date.UTC(day.year, day.month - 1, day.day, 12)
  ).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
}

/** The calendar year a date string names, or undefined when unparseable. */
export function calendarYear(value: string): number | undefined {
  return parseCalendarDate(value)?.year;
}

/** `YYYY-MM-DD` for the calendar day a date string names. */
export function calendarDateISO(value: string): string | undefined {
  const day = parseCalendarDate(value);
  if (!day) return undefined;
  const api = temporal();
  if (api) return api.PlainDate.from(day).toString();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${day.year}-${pad(day.month)}-${pad(day.day)}`;
}
