import { readStoredString, writeStoredString } from "@/utils/browserStorage";

// Repeat opens in one tab session get quicker until they snap open:
// opens 1–2 play in full, 3–4 at half length, and from the 5th on at once.
export function decayFactor(opens: number): number {
  if (opens <= 2) return 1;
  if (opens <= 4) return 0.5;
  return 0;
}

export function decayedDuration(baseMs: number, opens: number): number {
  return Math.round(baseMs * decayFactor(opens));
}

/**
 * Counts one open of `key` in this tab session and returns how long its
 * animation should run. Server renders and blocked storage keep the full
 * duration.
 */
export function nextDecayedDuration(key: string, baseMs: number): number {
  if (typeof window === "undefined") return baseMs;
  const stored = `decay:${key}`;
  const opens = Number(readStoredString(stored, "session") ?? 0) + 1;
  writeStoredString(stored, String(opens), "session");
  return decayedDuration(baseMs, opens);
}
