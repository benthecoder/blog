import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  SRS_INTERVALS_DAYS,
  dueCards,
  gradeCard,
  nextDueTimestamp,
  nextGoodIntervalDays,
  parseSrsStore,
} from "./srs";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 14, 12, 0, 0);

describe("wiki spaced repetition", () => {
  it("advances intervals on consecutive good ratings and caps at max box", () => {
    let state = gradeCard(undefined, "good", NOW);
    expect(state).toEqual({ box: 0, dueAt: NOW + 1 * DAY_MS });

    state = gradeCard(state, "good", NOW);
    expect(state).toEqual({ box: 1, dueAt: NOW + 3 * DAY_MS });

    state = gradeCard(state, "good", NOW);
    expect(state).toEqual({ box: 2, dueAt: NOW + 7 * DAY_MS });

    state = gradeCard(state, "good", NOW);
    expect(state).toEqual({ box: 3, dueAt: NOW + 14 * DAY_MS });

    state = gradeCard(state, "good", NOW);
    expect(state).toEqual({ box: 4, dueAt: NOW + 30 * DAY_MS });

    // Capped at the final interval.
    state = gradeCard(state, "good", NOW);
    expect(state.box).toBe(SRS_INTERVALS_DAYS.length - 1);
    expect(nextGoodIntervalDays(state)).toBe(30);
  });

  it("resets box and marks card due immediately on again", () => {
    const learned = { box: 3, dueAt: NOW + 14 * DAY_MS };
    expect(gradeCard(learned, "again", NOW)).toEqual({ box: 0, dueAt: NOW });
  });

  it("filters only due cards and reports the earliest upcoming due time", () => {
    const cards = [{ id: "a" }, { id: "b" }, { id: "c" }];
    const store = {
      a: { box: 1, dueAt: NOW + 3 * DAY_MS },
      b: { box: 0, dueAt: NOW - 1000 },
    };
    expect(dueCards(cards, store, NOW).map((c) => c.id)).toEqual(["b", "c"]);

    const futureOnly = {
      a: { box: 1, dueAt: NOW + 3 * DAY_MS },
      b: { box: 0, dueAt: NOW + 1 * DAY_MS },
      c: { box: 2, dueAt: NOW + 7 * DAY_MS },
    };
    expect(dueCards(cards, futureOnly, NOW)).toEqual([]);
    expect(nextDueTimestamp(cards, futureOnly, NOW)).toBe(NOW + 1 * DAY_MS);
  });

  it("ignores malformed or partial stored JSON safely", () => {
    expect(parseSrsStore(null)).toEqual({});
    expect(parseSrsStore("not-json")).toEqual({});
    expect(parseSrsStore("[]")).toEqual({});
    expect(
      parseSrsStore(
        JSON.stringify({
          good: { box: 2, dueAt: NOW },
          bad: { box: "oops" },
        })
      )
    ).toEqual({ good: { box: 2, dueAt: NOW } });
  });

  it("holds invariants across arbitrary rating sequences and timestamps", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            rating: fc.constantFrom("again" as const, "good" as const),
            deltaMs: fc.integer({ min: 0, max: 60 * DAY_MS }),
          }),
          { maxLength: 30 }
        ),
        (steps) => {
          let state: { box: number; dueAt: number } | undefined;
          let now = NOW;
          for (const { rating, deltaMs } of steps) {
            now += deltaMs;
            const next = gradeCard(state, rating, now);
            expect(next.box).toBeGreaterThanOrEqual(0);
            expect(next.box).toBeLessThan(SRS_INTERVALS_DAYS.length);
            expect(next.dueAt).toBeGreaterThanOrEqual(now);
            const ratingInvariant =
              rating === "again"
                ? next.box === 0 && next.dueAt === now
                : next.dueAt > now;
            expect(ratingInvariant).toBe(true);
            const roundTripped = parseSrsStore(
              JSON.stringify({ card: next })
            ).card;
            expect(roundTripped).toEqual(next);
            state = next;
          }
        }
      )
    );
  });
});
