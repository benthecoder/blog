import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { pointSilhouettes, wardPartitions } from "./ward";

const finiteCoord = fc.double({ min: -100, max: 100, noNaN: true });

describe("ward clustering properties", () => {
  it("produces complete, deterministic partitions across arbitrary point clouds", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 12 }).chain((n) =>
          fc.record({
            points: fc.array(
              fc.array(finiteCoord, { minLength: 2, maxLength: 2 }),
              {
                minLength: n,
                maxLength: n,
              }
            ),
            kMin: fc.integer({ min: 1, max: n }),
            kMax: fc.integer({ min: 1, max: n }),
          })
        ),
        ({ points, kMin, kMax }) => {
          const lo = Math.min(kMin, kMax);
          const hi = Math.max(kMin, kMax);
          const first = wardPartitions(points, lo, hi);
          const second = wardPartitions(points, lo, hi);

          expect([...first.keys()]).toEqual([...second.keys()]);
          for (let k = lo; k <= hi; k++) {
            const labels = first.get(k);
            expect(labels).toBeDefined();
            expect(labels).toEqual(second.get(k));
            expect(labels).toHaveLength(points.length);
            const unique = new Set(labels);
            expect(unique.size).toBe(k);
            for (const label of unique) {
              expect(label).toBeGreaterThanOrEqual(0);
              expect(label).toBeLessThan(k);
            }
          }
        }
      ),
      { numRuns: 60 }
    );
  });

  it("always returns finite silhouettes in [-1, 1], even for identical vectors", () => {
    // Regression: identical vectors used to divide 0 / 0 = NaN.
    const dupes = [
      [1, 1],
      [1, 1],
      [1, 1],
      [1, 1],
    ];
    expect(pointSilhouettes(dupes, [0, 0, 1, 1])).toEqual([0, 0, 0, 0]);

    fc.assert(
      fc.property(
        fc.array(fc.array(finiteCoord, { minLength: 2, maxLength: 2 }), {
          minLength: 2,
          maxLength: 10,
        }),
        (points) => {
          const k = Math.min(3, points.length);
          const labels = wardPartitions(points, k, k).get(k)!;
          const scores = pointSilhouettes(points, labels);
          expect(scores).toHaveLength(points.length);
          for (const score of scores) {
            expect(Number.isFinite(score)).toBe(true);
            expect(score).toBeGreaterThanOrEqual(-1 - 1e-12);
            expect(score).toBeLessThanOrEqual(1 + 1e-12);
          }
        }
      ),
      { numRuns: 60 }
    );
  });
});
