import fs from "fs";
import { KNOWLEDGE_MAP_JSON } from "@/config/paths";
import type { KnowledgeMapOutput } from "@/types/knowledgeMap";

export interface JournalEcho {
  slug: string;
  title: string;
}

export interface DatedEntry {
  slug: string;
  title: string;
  /** Sortable day, YYYY-MM-DD. */
  day: string;
}

/** slug → earlier journal entries it resembles, strongest first. */
export type EchoIndex = Map<string, JournalEcho[]>;

// Summary embeddings put most journal pairs between 0.70 and 0.77, where
// matches are mostly shared diary voice. From 0.82 up they tend to share a
// subject (a move, a trip, a series of days), so only those are shown.
const ECHO_MIN_SIMILARITY = 0.82;
const ECHO_LIMIT = 2;

/**
 * Picks up to `limit` entries that are strictly earlier than `entry` and at
 * least `threshold` similar, strongest first.
 */
export function pickEarlierEchoes(
  entry: DatedEntry,
  candidates: (JournalEcho & { day: string; similarity: number })[],
  threshold = ECHO_MIN_SIMILARITY,
  limit = ECHO_LIMIT
): JournalEcho[] {
  return candidates
    .filter(
      (candidate) =>
        candidate.slug !== entry.slug &&
        candidate.day < entry.day &&
        candidate.similarity >= threshold
    )
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit)
    .map(({ slug, title }) => ({ slug, title }));
}

/**
 * Builds the echo index from the knowledge map's similarity edges. Only
 * edges between two journal entries count, and each edge is filed under
 * the later entry, pointing back at the earlier one.
 */
export function buildEchoIndex(
  map: Pick<KnowledgeMapOutput, "data" | "similarityEdges">,
  journal: DatedEntry[]
): EchoIndex {
  const bySlug = new Map(journal.map((entry) => [entry.slug, entry]));
  const candidates = new Map<
    string,
    (JournalEcho & { day: string; similarity: number })[]
  >();
  const consider = (later: number, earlier: number, similarity: number) => {
    const a = bySlug.get(map.data[later]?.postSlug ?? "");
    const b = bySlug.get(map.data[earlier]?.postSlug ?? "");
    if (!a || !b || a.day <= b.day) return;
    const list = candidates.get(a.slug) ?? [];
    list.push({ slug: b.slug, title: b.title, day: b.day, similarity });
    candidates.set(a.slug, list);
  };
  for (const [i, j, similarity] of map.similarityEdges) {
    consider(i, j, similarity);
    consider(j, i, similarity);
  }
  const index: EchoIndex = new Map();
  for (const [slug, list] of candidates) {
    const entry = bySlug.get(slug)!;
    const echoes = pickEarlierEchoes(entry, list);
    if (echoes.length > 0) index.set(slug, echoes);
  }
  return index;
}

let cached: EchoIndex | null = null;

export function getJournalEchoes(
  slug: string,
  journal: DatedEntry[]
): JournalEcho[] {
  if (!cached) {
    cached = fs.existsSync(KNOWLEDGE_MAP_JSON)
      ? buildEchoIndex(
          JSON.parse(fs.readFileSync(KNOWLEDGE_MAP_JSON, "utf8")),
          journal
        )
      : new Map();
  }
  return cached.get(slug) ?? [];
}

/** "Feb 3, 2026" (the journal's display date) → "2026-02-03". */
export function journalDay(date: string): string {
  const parsed = new Date(`${date} UTC`);
  return Number.isNaN(parsed.getTime())
    ? ""
    : parsed.toISOString().slice(0, 10);
}
