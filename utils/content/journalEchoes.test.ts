import { describe, expect, it } from "vitest";
import { buildEchoIndex, journalDay, pickEarlierEchoes } from "./journalEchoes";

const entry = { slug: "c", title: "today", day: "2026-02-10" };

describe("pickEarlierEchoes", () => {
  it("keeps only strictly earlier entries", () => {
    const echoes = pickEarlierEchoes(entry, [
      { slug: "later", title: "later", day: "2026-02-11", similarity: 0.9 },
      { slug: "same", title: "same day", day: "2026-02-10", similarity: 0.9 },
      { slug: "c", title: "itself", day: "2026-02-01", similarity: 0.9 },
      { slug: "a", title: "earlier", day: "2026-02-09", similarity: 0.85 },
    ]);
    expect(echoes).toEqual([{ slug: "a", title: "earlier" }]);
  });

  it("drops matches under the similarity threshold", () => {
    const echoes = pickEarlierEchoes(entry, [
      { slug: "weak", title: "weak", day: "2026-01-01", similarity: 0.81 },
      { slug: "edge", title: "edge", day: "2026-01-02", similarity: 0.82 },
    ]);
    expect(echoes).toEqual([{ slug: "edge", title: "edge" }]);
  });

  it("returns at most two, strongest first", () => {
    const echoes = pickEarlierEchoes(entry, [
      { slug: "a", title: "a", day: "2026-01-01", similarity: 0.83 },
      { slug: "b", title: "b", day: "2026-01-02", similarity: 0.88 },
      { slug: "d", title: "d", day: "2026-01-03", similarity: 0.85 },
    ]);
    expect(echoes.map((echo) => echo.slug)).toEqual(["b", "d"]);
  });
});

describe("buildEchoIndex", () => {
  const journal = [
    { slug: "030126", title: "third", day: "2026-01-03" },
    { slug: "020126", title: "second", day: "2026-01-02" },
    { slug: "010126", title: "first", day: "2026-01-01" },
  ];
  const node = (postSlug: string) => ({ postSlug }) as never;

  it("files each edge under the later journal entry only", () => {
    const index = buildEchoIndex(
      {
        data: [node("010126"), node("020126"), node("030126"), node("essay")],
        similarityEdges: [
          [0, 2, 0.86],
          [1, 2, 0.84],
          [0, 1, 0.83],
          [2, 3, 0.95],
        ],
      },
      journal
    );
    expect(index.get("030126")).toEqual([
      { slug: "010126", title: "first" },
      { slug: "020126", title: "second" },
    ]);
    expect(index.get("020126")).toEqual([{ slug: "010126", title: "first" }]);
    expect(index.has("010126")).toBe(false);
    expect(index.has("essay")).toBe(false);
  });
});

describe("journalDay", () => {
  it("turns the display date into a sortable day", () => {
    expect(journalDay("Feb 3, 2026")).toBe("2026-02-03");
    expect(journalDay("Dec 31, 2025") < journalDay("Jan 1, 2026")).toBe(true);
  });
});
