// Property tests for the Curius copy. A seeded generator builds thousands of
// raw Curius payloads (nulls, blanks, unicode, tracking params, mention
// markup), and every property must hold for all of them. The seed is fixed so
// a failure reproduces; bump SEED locally to explore new cases.
import { describe, expect, it } from "vitest";
import {
  contentHashOf,
  normalizeUrl,
  toRecord,
  type CuriusRawBookmark,
} from "./curiusParse";
import {
  CURIUS_DELETE_COUNT_FLOOR,
  CURIUS_EXPORT_AGE_MS_MAX,
  CURIUS_EXPORT_INTERVAL_MS,
  CuriusSyncError,
  assertCuriusSave,
  assertFetchCoversLive,
  exportIsDue,
  exportIsStale,
  planSoftDeletes,
  softDeleteLimit,
} from "./curiusInvariants";
import { planUpserts, prepareSave } from "./curiusSync";
import { recordFromRow, type HashRow, type SaveRow } from "./curiusDb";

const SEED = 20261130;
const CASES = 2_000;

function seeded(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (max: number) => Math.floor(next() * max);
  const pick = <T>(items: readonly T[]): T => items[int(items.length)] as T;
  return { next, int, pick };
}

const WORDS = [
  "rust",
  "taiwan",
  " ",
  "",
  "  padded  ",
  "é‘中文",
  "@[ben](12)",
  "a\\b",
  "\n",
];
const HOSTS = ["example.com", "WWW.Example.com", "sub.blog.io", "xn--fsq.com"];
const QUERIES = [
  "",
  "?q=1",
  "?utm_source=x",
  "?b=2&a=1",
  "?fbclid=z&q=rust",
  "#top",
  "/?ref=hn",
];

function randomBookmark(
  random: ReturnType<typeof seeded>,
  id: number
): CuriusRawBookmark {
  const text = () =>
    random.next() < 0.15 ? null : random.pick(WORDS) + random.pick(WORDS);
  const list = <T>(make: () => T) =>
    random.next() < 0.2 ? null : Array.from({ length: random.int(4) }, make);
  return {
    id: random.next() < 0.5 ? id : String(id),
    createdAt: new Date(1.6e12 + random.int(2e11)).toISOString(),
    note: text(),
    notes: list(() => ({ text: text() })),
    highlights: list(() => ({
      text: text(),
      comments: list(() => ({ text: text() })),
    })),
    tags: list(() => ({
      name: random.pick(["ML", "SWE papers", "faith", "é", "中文", "🔥", " "]),
    })),
    link: {
      url: `https://${random.pick(HOSTS)}/${random.pick(["", "post", "post/"])}${random.pick(QUERIES)}`,
      title: text() ?? "",
    },
  };
}

function bookmarks(count: number, seed = SEED): CuriusRawBookmark[] {
  const random = seeded(seed);
  return Array.from({ length: count }, (_, index) =>
    randomBookmark(random, index + 1)
  );
}

function toStoredRow(raw: CuriusRawBookmark): SaveRow {
  // What Postgres hands back: the prepared row after a JSON round trip.
  const row = JSON.parse(JSON.stringify(prepareSave(raw))) as SaveRow;
  return row;
}

describe("curius write/read invariants", () => {
  it("every generated payload passes the write-side assertions", () => {
    for (const raw of bookmarks(CASES))
      expect(() => prepareSave(raw)).not.toThrow();
  });

  it("a row read back from the database passes the same assertions", () => {
    for (const raw of bookmarks(CASES)) {
      const written = toRecord(raw);
      const read = recordFromRow(toStoredRow(raw));
      expect(read.id).toBe(written.id);
      expect(read.passages).toEqual(written.passages);
      expect(read.highlights).toEqual(written.highlights);
      expect(contentHashOf({ ...read, comments: written.comments })).toBe(
        contentHashOf(written)
      );
    }
  });

  it("normalizeUrl is idempotent", () => {
    for (const raw of bookmarks(CASES)) {
      const once = normalizeUrl(raw.link.url);
      expect(normalizeUrl(once)).toBe(once);
    }
  });

  it("the content hash ignores key order and notices a changed highlight", () => {
    for (const raw of bookmarks(500)) {
      const reordered = Object.fromEntries(
        Object.entries(raw).reverse()
      ) as CuriusRawBookmark;
      expect(contentHashOf(toRecord(reordered))).toBe(
        contentHashOf(toRecord(raw))
      );
      const edited = {
        ...raw,
        highlights: [
          ...(raw.highlights ?? []),
          { text: "a new highlight", comments: [] },
        ],
      };
      expect(contentHashOf(toRecord(edited))).not.toBe(
        contentHashOf(toRecord(raw))
      );
    }
  });

  it("rejects a broken record instead of storing it", () => {
    const save = toRecord(bookmarks(1)[0]!);
    expect(() => assertCuriusSave({ ...save, id: "" })).toThrow(/id/);
    expect(() =>
      assertCuriusSave({ ...save, createdAt: "not a date" })
    ).toThrow(/createdAt/);
    expect(() =>
      assertCuriusSave({ ...save, passages: [{ text: "", comments: [] }] })
    ).toThrow(/passage/);
    expect(() =>
      assertCuriusSave({ ...save, highlights: [...save.highlights, "extra"] })
    ).toThrow(/highlights/);
  });
});

describe("soft-delete guard", () => {
  it("allows max(25, 1%) deletions and no more", () => {
    expect(softDeleteLimit(0)).toBe(CURIUS_DELETE_COUNT_FLOOR);
    expect(softDeleteLimit(2_000)).toBe(CURIUS_DELETE_COUNT_FLOOR);
    expect(softDeleteLimit(3202)).toBe(32);
    expect(softDeleteLimit(10_000)).toBe(100);
    const liveIds = Array.from({ length: 3202 }, (_, i) => String(i));
    const seenAllBut = (missing: number) => new Set(liveIds.slice(missing));
    expect(
      planSoftDeletes({
        liveIds,
        seenIds: seenAllBut(32),
        allowMassDelete: false,
      })
    ).toHaveLength(32);
    expect(() =>
      planSoftDeletes({
        liveIds,
        seenIds: seenAllBut(33),
        allowMassDelete: false,
      })
    ).toThrow(CuriusSyncError);
    expect(
      planSoftDeletes({
        liveIds,
        seenIds: seenAllBut(800),
        allowMassDelete: true,
      })
    ).toHaveLength(800);
  });

  it("never deletes when Curius returns nothing, even with the flag", () => {
    expect(() =>
      planSoftDeletes({
        liveIds: ["1"],
        seenIds: new Set(),
        allowMassDelete: true,
      })
    ).toThrow(/no saves/);
  });

  it("refuses a full fetch far short of the live count before any write", () => {
    expect(() =>
      assertFetchCoversLive({
        fetchedCount: 3000,
        liveCount: 3202,
        allowMassDelete: false,
      })
    ).toThrow(/refusing/);
    expect(() =>
      assertFetchCoversLive({
        fetchedCount: 3170,
        liveCount: 3202,
        allowMassDelete: false,
      })
    ).not.toThrow();
    expect(() =>
      assertFetchCoversLive({
        fetchedCount: 3000,
        liveCount: 3202,
        allowMassDelete: true,
      })
    ).not.toThrow();
  });
});

describe("export schedule", () => {
  const now = Date.parse("2026-11-30T11:00:00Z");
  it("is due weekly and stale after eight days", () => {
    expect(CURIUS_EXPORT_AGE_MS_MAX).toBeGreaterThan(CURIUS_EXPORT_INTERVAL_MS);
    expect(exportIsDue(null, now)).toBe(true);
    expect(exportIsStale(null, now)).toBe(true);
    const sixDays = new Date(now - 6 * 864e5);
    const sevenDays = new Date(now - 7 * 864e5);
    const nineDays = new Date(now - 9 * 864e5);
    expect(exportIsDue(sixDays, now)).toBe(false);
    expect(exportIsDue(sevenDays, now)).toBe(true);
    expect(exportIsStale(sevenDays, now)).toBe(false);
    expect(exportIsStale(nineDays, now)).toBe(true);
  });
});

// A small simulation in the spirit of TigerBeetle's VOPR: a fake Curius feed
// gains, edits, and loses saves over many weeks while an in-memory table runs
// the same plan functions the sync uses. The table must always match the feed.
describe("simulated weeks of syncing", () => {
  it("keeps the table equal to the feed", () => {
    const random = seeded(SEED + 1);
    let nextId = 1;
    const feed = new Map<string, CuriusRawBookmark>();
    for (const raw of bookmarks(200, SEED + 2))
      feed.set(String(raw.id), { ...raw, id: nextId++ });
    const table = new Map<string, HashRow>();

    for (let week = 0; week < 40; week++) {
      for (let add = random.int(30); add > 0; add--) {
        const raw = randomBookmark(random, nextId++);
        feed.set(String(raw.id), raw);
      }
      for (const [id, raw] of feed) {
        if (random.next() < 0.02)
          feed.set(id, { ...raw, note: `edited week ${week}` });
        if (random.next() < 0.002) feed.delete(id);
      }
      const fetched = [...feed.values()];
      const liveIds = [...table]
        .filter(([, row]) => !row.deleted)
        .map(([id]) => id);
      if (liveIds.length) {
        assertFetchCoversLive({
          fetchedCount: fetched.length,
          liveCount: liveIds.length,
          allowMassDelete: false,
        });
      }
      const seenIds = new Set(fetched.map((raw) => String(raw.id)));
      const deleteIds = planSoftDeletes({
        liveIds,
        seenIds,
        allowMassDelete: false,
      });
      const plan = planUpserts(fetched, table);
      for (const row of plan.rows)
        table.set(row.id, { hash: row.content_hash, deleted: false });
      for (const id of deleteIds)
        table.set(id, { ...table.get(id)!, deleted: true });

      const live = [...table]
        .filter(([, row]) => !row.deleted)
        .map(([id]) => id)
        .sort();
      expect(live).toEqual([...seenIds].sort());
      for (const raw of fetched) {
        expect(table.get(String(raw.id))?.hash).toBe(
          contentHashOf(toRecord(raw))
        );
      }
      expect(planUpserts(fetched, table).rows).toHaveLength(0);
    }
  }, 30_000);
});
