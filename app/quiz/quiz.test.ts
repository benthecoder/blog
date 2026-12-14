import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { ART_QUIZ_JSON } from "@/config/paths";
import { ART_QUIZ_SCORING, CUTS, MOVEMENTS } from "@/scripts/artQuiz/config";
import {
  deal,
  deriveChoices,
  fold,
  justify,
  QuizDeckSchema,
  resolveAnswer,
  rowRatio,
  suggest,
  summarizeGroups,
  WIDE_RATIO,
  type QuizChoice,
  type QuizItem,
} from "./quiz";

function makeItem(overrides: Partial<QuizItem> = {}): QuizItem {
  return {
    id: overrides.id ?? "Q1",
    title: overrides.title ?? "Untitled",
    answer: overrides.answer ?? "Claude Monet",
    group: overrides.group ?? "Impressionism",
    image: overrides.image ?? "/images/quiz/art/Q1.webp",
    tile: overrides.tile ?? "/images/quiz/art/tiles/Q1.webp",
    ratio: overrides.ratio ?? 1.25,
    ...overrides,
  };
}

describe("fold", () => {
  it("normalizes accents, case, and punctuation", () => {
    expect(fold("Albrecht Dürer")).toBe("albrecht durer");
    expect(fold("Diego Velázquez")).toBe("diego velazquez");
    expect(fold("Katsushika Hokusai!")).toBe("katsushika hokusai");
  });
});

describe("suggest & resolveAnswer", () => {
  const choices: QuizChoice[] = [
    { name: "Claude Monet", group: "Impressionism", count: 12 },
    { name: "Piet Mondrian", group: "Early Modern", count: 5 },
    { name: "Édouard Manet", group: "Impressionism", count: 10 },
    { name: "Albrecht Dürer", group: "Northern Renaissance", count: 8 },
  ];

  it("ranks exact match first, then word-prefix ties by item count", () => {
    const matches = suggest("mon", choices);
    expect(matches.map((m) => m.name)).toEqual([
      "Claude Monet",
      "Piet Mondrian",
    ]);
  });

  it("ignores accents and case", () => {
    expect(resolveAnswer("durer", choices)?.name).toBe("Albrecht Dürer");
    expect(resolveAnswer("EDOUARD MANET", choices)?.name).toBe("Édouard Manet");
  });

  it("returns null for ambiguous or empty queries", () => {
    expect(resolveAnswer("", choices)).toBeNull();
    expect(resolveAnswer("mon", choices)).toBeNull();
    expect(resolveAnswer("monet", choices)?.name).toBe("Claude Monet");
  });
});

describe("deal", () => {
  it("deals one item per answer before any answer repeats", () => {
    const items = [
      makeItem({ id: "1", answer: "A" }),
      makeItem({ id: "2", answer: "A" }),
      makeItem({ id: "3", answer: "B" }),
      makeItem({ id: "4", answer: "B" }),
      makeItem({ id: "5", answer: "C" }),
    ];
    const rounds = deal(items, 3, () => 0.5);
    expect(rounds).toHaveLength(3);
    expect(new Set(rounds.map((r) => r.item.answer)).size).toBe(3);
  });

  it("caps at pool size when count exceeds available items", () => {
    const items = [makeItem({ id: "1" }), makeItem({ id: "2" })];
    expect(deal(items, 10)).toHaveLength(2);
  });
});

describe("deriveChoices & summarizeGroups", () => {
  it("counts answers and orders groups by provided order", () => {
    const items = [
      makeItem({ id: "1", answer: "Monet", group: "Impressionism" }),
      makeItem({ id: "2", answer: "Monet", group: "Impressionism" }),
      makeItem({ id: "3", answer: "Giotto", group: "Medieval" }),
    ];
    expect(deriveChoices(items)).toEqual([
      { name: "Giotto", group: "Medieval", count: 1 },
      { name: "Monet", group: "Impressionism", count: 2 },
    ]);
    expect(
      summarizeGroups(items, ["Medieval", "Baroque", "Impressionism"])
    ).toEqual([
      { name: "Medieval", count: 1, answers: 1 },
      { name: "Impressionism", count: 2, answers: 1 },
    ]);
  });
});

describe("justify & rowRatio", () => {
  it("clamps extreme aspect ratios", () => {
    expect(rowRatio({ ratio: 0.2 })).toBe(0.6);
    expect(rowRatio({ ratio: 10 })).toBe(2.4);
    expect(rowRatio({ ratio: 1.5 })).toBe(1.5);
  });

  it("breaks rounds into justified rows with last row left-aligned", () => {
    const rounds = Array.from({ length: 7 }, (_, i) => ({
      item: makeItem({ id: `Q${i}`, ratio: 1.5 }),
      misses: [],
      outcome: "solved" as const,
    }));
    const rows = justify(rounds, (r) => rowRatio(r.item), 900, 200, 20);
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.slice(0, -1).every((r) => r.full)).toBe(true);
    expect(rows.at(-1)?.full).toBe(false);
    expect(rows.reduce((sum, r) => sum + r.items.length, 0)).toBe(7);
  });
});

describe("art quiz deck invariants", () => {
  it("validates public/data/quiz/art.json against the schema and canon rules", () => {
    const raw: unknown = JSON.parse(fs.readFileSync(ART_QUIZ_JSON, "utf8"));
    const deck = QuizDeckSchema.parse(raw);

    expect(deck.length).toBeGreaterThanOrEqual(900);
    expect(new Set(deck.map((item) => item.id)).size).toBe(deck.length);
    expect(deck.filter((item) => item.id in CUTS)).toEqual([]);

    const perArtist = new Map<string, number>();
    for (const item of deck) {
      expect(MOVEMENTS).toContain(item.group);
      expect(item.image).toMatch(/^\/images\/quiz\/art\/.+\.webp$/);
      expect(item.tile).toMatch(/^\/images\/quiz\/art\/tiles\/.+\.webp$/);
      expect(item.sourceUrl).toMatch(/^https:\/\//);
      expect(item.ratio).toBeGreaterThan(0.1);
      perArtist.set(item.answer, (perArtist.get(item.answer) ?? 0) + 1);
    }
    expect(Math.max(...perArtist.values())).toBeLessThanOrEqual(
      ART_QUIZ_SCORING.artistCap
    );

    const scrolls = deck.filter(
      (item) => item.group === "Chinese painting" && item.ratio > WIDE_RATIO
    );
    expect(scrolls.length).toBeGreaterThanOrEqual(3);
  });
});
