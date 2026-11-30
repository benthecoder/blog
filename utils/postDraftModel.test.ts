import { describe, expect, it } from "vitest";
import {
  adjacentSlugs,
  autosaveDue,
  blankTemplate,
  loadedFrontmatter,
  newPostDate,
  saveRequestBody,
  saveSlug,
  shiftDate,
} from "@/app/admin/edit/[slug]/postDraftModel";

describe("shiftDate", () => {
  it("crosses month, year and leap-day boundaries", () => {
    expect(shiftDate("2026-01-31", 1)).toBe("2026-02-01");
    expect(shiftDate("2026-01-01", -1)).toBe("2025-12-31");
    expect(shiftDate("2028-02-28", 1)).toBe("2028-02-29");
    expect(shiftDate("2026-03-08", 1)).toBe("2026-03-09");
  });
  it("is undone by the opposite shift", () => {
    for (let day = 0; day < 800; day++) {
      const date = shiftDate("2025-01-01", day);
      expect(shiftDate(shiftDate(date, 1), -1)).toBe(date);
    }
  });
});

describe("new posts", () => {
  it("formats the day the way frontmatter stores it", () => {
    const { dateObj, formattedDate } = newPostDate("2026-01-02");
    expect(formattedDate).toBe("Jan 2, 2026");
    expect(dateObj.getDay()).toBe(5);
    expect(blankTemplate(formattedDate)).toContain("date: Jan 2, 2026");
  });
  it("names dated posts DDMMYY and undated ones by timestamp", () => {
    const base = { slug: "new", nowMs: 1_700_000_000_000 };
    expect(saveSlug({ ...base, isNew: true, dateParam: "2026-01-02" })).toBe(
      "020126"
    );
    expect(saveSlug({ ...base, isNew: true, dateParam: null })).toBe(
      "1700000000000"
    );
    expect(saveSlug({ ...base, isNew: false, dateParam: "2026-01-02" })).toBe(
      "new"
    );
  });
});

describe("adjacentSlugs", () => {
  it("returns neighbours and nulls at the ends", () => {
    const order = ["a", "b", "c"];
    expect(adjacentSlugs(order, "b")).toEqual({ prevSlug: "a", nextSlug: "c" });
    expect(adjacentSlugs(order, "a")).toEqual({
      prevSlug: null,
      nextSlug: "b",
    });
    expect(adjacentSlugs(order, "c")).toEqual({
      prevSlug: "b",
      nextSlug: null,
    });
  });
  it("treats an unknown slug as before the first post", () => {
    expect(adjacentSlugs(["a", "b"], "z")).toEqual({
      prevSlug: null,
      nextSlug: "a",
    });
  });
});

describe("loadedFrontmatter", () => {
  const data = {
    content: "body",
    title: "T",
    subtitle: "S",
    format: "essay",
    date: "Jan 2, 2026",
    updated: "Jan 3, 2026",
    tags: "a, b",
  };
  it("keeps the post key order and drops essay-only keys", () => {
    expect(Object.entries(loadedFrontmatter(data, false))).toEqual([
      ["title", "T"],
      ["format", "essay"],
      ["tags", "a, b"],
      ["date", "Jan 2, 2026"],
    ]);
  });
  it("keeps the essay key order and omits empty optional keys", () => {
    expect(Object.keys(loadedFrontmatter(data, true))).toEqual([
      "title",
      "subtitle",
      "format",
      "date",
      "updated",
      "tags",
    ]);
    expect(
      Object.keys(
        loadedFrontmatter({ content: "", date: "d", title: "T" }, true)
      )
    ).toEqual(["title", "subtitle", "date"]);
  });
});

describe("saveRequestBody", () => {
  const base = {
    content: "body",
    slug: "020126",
    isNew: false,
    fallbackDate: "Jan 2, 2026",
  };
  it("trims fields and falls back to the loaded date", () => {
    expect(
      saveRequestBody({
        ...base,
        isEssay: false,
        frontmatter: { title: " T ", tags: " a ", date: "" },
      })
    ).toEqual({
      slug: "020126",
      title: "T",
      tags: "a",
      date: "Jan 2, 2026",
      content: "body",
      isNew: false,
    });
  });
  it("adds the essay fields and kind marker", () => {
    expect(
      saveRequestBody({
        ...base,
        isEssay: true,
        frontmatter: { title: "T", subtitle: " s ", format: "essay" },
      })
    ).toMatchObject({
      kind: "essay",
      subtitle: "s",
      updated: "",
      format: "essay",
    });
  });
});

describe("autosaveDue", () => {
  const ready = {
    isNew: false,
    isDraft: true,
    hasUnsavedChanges: true,
    busy: false,
    markdown: "b",
    lastTried: "a",
  };
  it("saves a changed draft once per distinct text", () => {
    expect(autosaveDue(ready)).toBe(true);
    expect(autosaveDue({ ...ready, lastTried: "b" })).toBe(false);
  });
  it("never autosaves new files, live posts, clean or busy editors", () => {
    expect(autosaveDue({ ...ready, isNew: true })).toBe(false);
    expect(autosaveDue({ ...ready, isDraft: false })).toBe(false);
    expect(autosaveDue({ ...ready, hasUnsavedChanges: false })).toBe(false);
    expect(autosaveDue({ ...ready, busy: true })).toBe(false);
  });
});
