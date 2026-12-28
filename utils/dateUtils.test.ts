import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  calendarDateISO,
  calendarYear,
  extractPostDate,
  formatDay,
  postDateISO,
  toISODateString,
} from "./dateUtils";

describe("extractPostDate", () => {
  it("parses ISO frontmatter dates", () => {
    const d = extractPostDate("posts/x.md", { date: "2024-03-15" });
    expect(toISODateString(d)).toBe("2024-03-15");
  });

  it("parses written month names, with and without comma", () => {
    expect(
      extractPostDate("posts/x.md", { date: "March 15, 2024" }).getMonth()
    ).toBe(2);
    expect(
      extractPostDate("posts/x.md", { date: "mar 5 2024" }).getDate()
    ).toBe(5);
  });

  it("falls back to MMDDYY filename when frontmatter is missing", () => {
    const d = extractPostDate("posts/010225.md", null);
    expect(d.getFullYear()).toBe(2025);
    expect(d.getMonth()).toBe(0);
    expect(d.getDate()).toBe(2);
  });

  it("falls back to the default date when nothing parses", () => {
    const d = extractPostDate("posts/yosemite.md", { date: "not a date" });
    expect(d.getFullYear()).toBe(2020);
  });
});

describe("toISODateString", () => {
  it("keeps the local calendar day for written dates", () => {
    const d = extractPostDate("posts/x.md", { date: "Jan 5, 2024" });
    expect(toISODateString(d)).toBe("2024-01-05");
  });

  it("keeps the local calendar day for filename dates", () => {
    expect(toISODateString(extractPostDate("posts/010524.md", null))).toBe(
      "2024-01-05"
    );
  });
});

describe("postDateISO", () => {
  it("normalizes frontmatter date forms to YYYY-MM-DD", () => {
    expect(postDateISO("Dec 29, 2025")).toBe("2025-12-29");
    expect(postDateISO("Jun 1, 2024")).toBe("2024-06-01");
    expect(postDateISO("2025-01-02")).toBe("2025-01-02");
  });

  it("returns undefined for garbage", () => {
    expect(postDateISO("not a date")).toBeUndefined();
  });
});

// The suite runs under several TZ values (see the timezone cases below), so
// every expectation is an exact string rather than a locale-dependent one.
const temporalAvailable =
  typeof (globalThis as { Temporal?: unknown }).Temporal !== "undefined";

describe(`formatDay (Temporal ${temporalAvailable ? "on" : "off"}, TZ=${process.env.TZ ?? "system"})`, () => {
  it("keeps an ISO calendar day on the day it names", () => {
    expect(formatDay("2026-12-21")).toBe("December 21, 2026");
    expect(formatDay("2026-01-01")).toBe("January 1, 2026");
    expect(formatDay("2024-02-29")).toBe("February 29, 2024");
  });

  it("reads written frontmatter dates as the day they name", () => {
    expect(formatDay("Feb 17, 2025")).toBe("February 17, 2025");
    expect(formatDay("Nov 12 2024")).toBe("November 12, 2024");
    expect(formatDay("March 1, 2024")).toBe("March 1, 2024");
  });

  it("honors the caller's format options", () => {
    expect(
      formatDay("2026-12-21", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    ).toBe("Dec 21, 2026");
    expect(formatDay("2026-12-21", { month: "short", year: "numeric" })).toBe(
      "Dec 2026"
    );
    expect(
      formatDay("2025-02-17", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    ).toBe("Monday, February 17, 2025");
  });

  it("reads a Date by its local calendar fields", () => {
    expect(formatDay(new Date(2026, 11, 21, 0, 30))).toBe("December 21, 2026");
    expect(formatDay(new Date(2026, 11, 21, 23, 30))).toBe("December 21, 2026");
  });

  it("returns an empty string for text that is not a real day", () => {
    expect(formatDay("")).toBe("");
    expect(formatDay("not a date")).toBe("");
    expect(formatDay("2026-02-30")).toBe("");
    expect(formatDay("2026-13-01")).toBe("");
  });
});

describe("calendarYear and calendarDateISO", () => {
  it("reads the year of the day as written", () => {
    expect(calendarYear("2026-01-01")).toBe(2026);
    expect(calendarYear("Jan 1, 2024")).toBe(2024);
    expect(calendarYear("nope")).toBeUndefined();
  });

  it("normalizes written and ISO dates to YYYY-MM-DD", () => {
    expect(calendarDateISO("Dec 29, 2025")).toBe("2025-12-29");
    expect(calendarDateISO("Jun 1, 2024")).toBe("2024-06-01");
    expect(calendarDateISO("2025-01-02")).toBe("2025-01-02");
    expect(calendarDateISO("2025-02-30")).toBeUndefined();
  });

  it("agrees with postDateISO on every post date form", () => {
    for (const date of ["Dec 29, 2025", "Jun 1, 2024", "2025-01-02"]) {
      expect(calendarDateISO(date)).toBe(postDateISO(date));
    }
  });
});

// Vitest workers do not inherit --harmony-temporal, so stand in a Temporal
// whose PlainDate rejects impossible ISO days and formats in UTC, like the
// real one, and check the Temporal branch gives the same answers.
describe("formatDay through the Temporal branch", () => {
  const globals = globalThis as { Temporal?: unknown };
  const original = globals.Temporal;

  beforeAll(() => {
    globals.Temporal = {
      PlainDate: {
        from(item: string | { year: number; month: number; day: number }) {
          const [year = NaN, month = NaN, day = NaN] =
            typeof item === "string"
              ? item.split("-").map(Number)
              : [item.year, item.month, item.day];
          const utc = new Date(Date.UTC(year, month - 1, day, 12));
          if (
            utc.getUTCFullYear() !== year ||
            utc.getUTCMonth() !== month - 1 ||
            utc.getUTCDate() !== day
          )
            throw new RangeError("invalid day");
          return {
            year,
            month,
            day,
            toString: () =>
              `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
            toLocaleString: (
              locale: string,
              options: Intl.DateTimeFormatOptions
            ) =>
              utc.toLocaleDateString(locale, { ...options, timeZone: "UTC" }),
          };
        },
      },
    };
  });

  afterAll(() => {
    globals.Temporal = original;
  });

  it("uses Temporal.PlainDate and stays on the written day", () => {
    expect(typeof globals.Temporal).toBe("object");
    expect(formatDay("2026-12-21")).toBe("December 21, 2026");
    expect(formatDay("Jan 1, 2024")).toBe("January 1, 2024");
    expect(formatDay("2026-02-30")).toBe("");
    expect(calendarDateISO("Jun 1, 2024")).toBe("2024-06-01");
    expect(calendarYear("2026-01-01")).toBe(2026);
  });
});
