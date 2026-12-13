import { describe, expect, it } from "vitest";
import {
  buildMonthCells,
  CALENDAR_CELL_COUNT,
  dailySlugDateKey,
  formatMonthParam,
  indexCalendarPosts,
  parseMonthParam,
  shiftMonth,
} from "./calendarModel";

describe("calendarModel", () => {
  it("always produces a fixed 42-cell grid across every month of a year", () => {
    for (let month = 0; month < 12; month++) {
      const cells = buildMonthCells(2026, month);
      expect(cells).toHaveLength(CALENDAR_CELL_COUNT);
      const days = cells.filter((c): c is number => c !== null);
      const expectedDays = new Date(2026, month + 1, 0).getDate();
      expect(days).toHaveLength(expectedDays);
      expect(days[0]).toBe(1);
      expect(days[days.length - 1]).toBe(expectedDays);
    }
  });

  it("parses valid YYYY-MM month params and falls back safely on bad input", () => {
    const fallback = new Date(2026, 4, 15);
    expect(parseMonthParam("2025-11", fallback)).toEqual({
      year: 2025,
      month: 10,
    });
    expect(parseMonthParam("2025-00", fallback)).toEqual({
      year: 2026,
      month: 4,
    });
    expect(parseMonthParam("2025-13", fallback)).toEqual({
      year: 2026,
      month: 4,
    });
    expect(parseMonthParam("not-a-month", fallback)).toEqual({
      year: 2026,
      month: 4,
    });
    expect(parseMonthParam(null, fallback)).toEqual({ year: 2026, month: 4 });
  });

  it("shifts across year boundaries and formats YYYY-MM", () => {
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(formatMonthParam(2026, 0)).toBe("2026-01");
    expect(formatMonthParam(2026, 11)).toBe("2026-12");
  });

  it("indexes daily posts, summarizes draft months chronologically, and surfaces non-daily drafts", () => {
    const posts = [
      {
        slug: "050526",
        title: "published",
        date: "May 5, 2026",
        isDraft: false,
      },
      {
        slug: "050526",
        title: "draft override",
        date: "May 5, 2026",
        isDraft: true,
      },
      {
        slug: "100526",
        title: "second may draft",
        date: "May 10, 2026",
        isDraft: true,
      },
      {
        slug: "201225",
        title: "dec draft",
        date: "Dec 20, 2025",
        isDraft: true,
      },
      { slug: "why-tea", title: "why tea", date: "May 2, 2026", isDraft: true },
      { slug: "alone", title: "alone", date: "Jan 1, 2026", isDraft: false },
    ];
    const { byDate, draftMonths, nonDailyDrafts } = indexCalendarPosts(
      posts,
      2026
    );
    expect(dailySlugDateKey("050526")).toBe("2026-05-05");
    expect(dailySlugDateKey("why-tea")).toBeNull();
    expect(byDate.get("2026-05-05")?.title).toBe("draft override");
    expect(draftMonths).toEqual([
      { key: "2025-12", year: 2025, month: 11, label: "Dec 2025", count: 1 },
      { key: "2026-05", year: 2026, month: 4, label: "May", count: 2 },
    ]);
    expect(nonDailyDrafts.map((p) => p.slug)).toEqual(["why-tea"]);
  });
});
