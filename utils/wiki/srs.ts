export const SRS_STORAGE_KEY = "wiki-srs-v1";

/** Leitner-style review intervals in days after each consecutive "good" rating. */
export const SRS_INTERVALS_DAYS = [1, 3, 7, 14, 30] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface CardSchedule {
  box: number;
  dueAt: number;
}

export type SrsStore = Record<string, CardSchedule>;

export function parseSrsStore(raw: string | null): SrsStore {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const clean: SrsStore = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (
        value &&
        typeof value === "object" &&
        typeof (value as CardSchedule).box === "number" &&
        Number.isFinite((value as CardSchedule).box) &&
        typeof (value as CardSchedule).dueAt === "number" &&
        Number.isFinite((value as CardSchedule).dueAt)
      ) {
        clean[id] = {
          box: Math.max(0, Math.floor((value as CardSchedule).box)),
          dueAt: (value as CardSchedule).dueAt,
        };
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function nextGoodIntervalDays(prev: CardSchedule | undefined): number {
  const nextBox = prev
    ? Math.min(prev.box + 1, SRS_INTERVALS_DAYS.length - 1)
    : 0;
  return SRS_INTERVALS_DAYS[nextBox] ?? SRS_INTERVALS_DAYS[0];
}

export function gradeCard(
  prev: CardSchedule | undefined,
  rating: "again" | "good",
  now: number
): CardSchedule {
  if (rating === "again") {
    return { box: 0, dueAt: now };
  }
  const nextBox = prev
    ? Math.min(prev.box + 1, SRS_INTERVALS_DAYS.length - 1)
    : 0;
  const days = SRS_INTERVALS_DAYS[nextBox] ?? SRS_INTERVALS_DAYS[0];
  return { box: nextBox, dueAt: now + days * DAY_MS };
}

export function dueCards<T extends { id: string }>(
  cards: readonly T[],
  store: SrsStore,
  now: number
): T[] {
  return cards.filter((card) => {
    const entry = store[card.id];
    return !entry || entry.dueAt <= now;
  });
}

export function nextDueTimestamp(
  cards: readonly { id: string }[],
  store: SrsStore,
  now: number
): number | null {
  let earliest: number | null = null;
  for (const card of cards) {
    const entry = store[card.id];
    if (!entry || entry.dueAt <= now) return now;
    if (earliest === null || entry.dueAt < earliest) {
      earliest = entry.dueAt;
    }
  }
  return earliest;
}
