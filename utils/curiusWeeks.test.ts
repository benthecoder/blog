import { describe, expect, it } from "vitest";
import {
  civilDate,
  currentWeekId,
  groupReadingWeeks,
  parseWeekId,
  weekBounds,
  weekIdOf,
  weekLabel,
} from "./curiusWeeks";

describe("curius weeks", () => {
  it("starts the week on monday in Chicago, as in 'week of nov 23'", () => {
    // Thursday 26 Nov 2026 12:00 Chicago is 18:00 UTC.
    const saved = new Date("2026-11-26T18:00:00.000Z");
    expect(weekIdOf(civilDate(saved))).toBe("2026-11-23");
    expect(weekLabel("2026-11-23", new Date("2026-11-30T18:00:00.000Z"))).toBe(
      "week of nov 23"
    );
  });

  it("puts a sunday with the week that started the previous monday", () => {
    const sunday = new Date("2026-11-29T18:00:00.000Z");
    expect(weekIdOf(civilDate(sunday))).toBe("2026-11-23");
    const nextMonday = new Date("2026-11-30T06:00:00.000Z");
    expect(weekIdOf(civilDate(nextMonday))).toBe("2026-11-30");
  });

  it("includes the year when the week is not in the current year", () => {
    expect(weekLabel("2025-12-29", new Date("2026-11-30T18:00:00.000Z"))).toBe(
      "week of dec 29 2025"
    );
  });

  it("rejects dates that are not a monday", () => {
    expect(parseWeekId("2026-11-24")).toBeNull();
    expect(parseWeekId("2026-13-01")).toBeNull();
  });

  it("bounds a week from monday midnight to the next monday in Chicago", () => {
    const bounds = weekBounds("2026-11-23");
    expect(bounds).not.toBeNull();
    expect(weekIdOf(civilDate(bounds!.start))).toBe("2026-11-23");
    expect(civilDate(bounds!.start)).toMatchObject({
      year: 2026,
      month: 11,
      day: 23,
    });
    expect(weekIdOf(civilDate(bounds!.end))).toBe("2026-11-30");
  });

  it("groups a reading list newest week first when given newest-first links", () => {
    const weeks = groupReadingWeeks(
      [
        {
          id: "2",
          title: "newer",
          url: "https://a.com/2",
          host: "a.com",
          createdAt: "2026-11-30T18:00:00.000Z",
          highlightCount: 0,
        },
        {
          id: "1",
          title: "older",
          url: "https://a.com/1",
          host: "a.com",
          createdAt: "2026-11-26T18:00:00.000Z",
          highlightCount: 3,
        },
      ],
      new Date("2026-11-30T18:00:00.000Z")
    );
    expect(weeks.map((week) => week.id)).toEqual(["2026-11-30", "2026-11-23"]);
    expect(weeks[1]?.label).toBe("week of nov 23");
    expect(weeks[1]?.links).toHaveLength(1);
  });

  it("names the current week from now", () => {
    expect(currentWeekId(new Date("2026-11-26T18:00:00.000Z"))).toBe(
      "2026-11-23"
    );
  });
});
