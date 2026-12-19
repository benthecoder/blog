import { describe, expect, it } from "vitest";
import {
  decayFactor,
  decayedDuration,
  nextDecayedDuration,
} from "./animationDecay";

describe("animation decay", () => {
  it("keeps the first two opens full, halves the next two, then snaps", () => {
    expect([1, 2, 3, 4, 5, 6, 40].map(decayFactor)).toEqual([
      1, 1, 0.5, 0.5, 0, 0, 0,
    ]);
    expect([1, 2, 3, 4, 5].map((n) => decayedDuration(200, n))).toEqual([
      200, 200, 100, 100, 0,
    ]);
    expect(decayedDuration(125, 3)).toBe(63);
  });

  it("keeps the full duration on the server", () => {
    expect(nextDecayedDuration("curius-note", 200)).toBe(200);
  });
});
