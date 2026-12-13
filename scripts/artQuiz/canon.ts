import { fold } from "../../app/quiz/quiz";
import {
  AP_ART_HISTORY,
  ARTIST_MOVEMENTS,
  ART_QUIZ_SCORING,
  MOVEMENT_RULES,
  type Movement,
} from "./config";
import type { Highlights } from "./museums";
import type { Creator, PoolWork } from "./wikidata";

export type Candidate = {
  qid: string;
  title: string;
  artist: Creator;
  movement: Movement;
  year: number | null;
  collection: string;
  sitelinks: number;
  ap: number | null;
  highlight: boolean;
  score: number;
  work: PoolWork;
};

export type Rejection = {
  qid: string;
  title: string;
  artist: string;
  score: number;
  reason: string;
};

const lastWord = (text: string) => fold(text).split(" ").at(-1) ?? "";

function fallbackMovement(artist: Creator): Movement {
  const where = artist.countries.join(" ");
  const born = artist.born ?? 1800;
  if (/japan|tokugawa|edo|ashikaga|kamakura/i.test(where))
    return "Japanese painting";
  if (/china|qing|ming|song|yuan|tang|chinese/i.test(where))
    return "Chinese painting";
  if (/iran|persia|safavid|timurid|mughal|india|ottoman|afghan/i.test(where))
    return "West & South Asian";
  const northern =
    /netherlands|flanders|belgium|germany|holy roman|habsburg|burgund|bruges/i.test(
      where
    );
  if (born < 1370) return "Medieval";
  if (northern && born < 1560) return "Northern Renaissance";
  if (born < 1450) return "Early Renaissance";
  if (born < 1530) return "High Renaissance";
  if (/dutch republic|netherlands/i.test(where) && born < 1680)
    return "Dutch Golden Age";
  if (born < 1680) return "Baroque";
  if (born < 1730) return "Rococo";
  if (born < 1770) return "Neoclassicism";
  if (born < 1810) return "Romanticism";
  if (born < 1835) return "Realism";
  if (born < 1855) return "Impressionism";
  if (born < 1868) return "Post-Impressionism";
  return "Early Modern";
}

export function movementOf(artist: Creator): Movement {
  const pinned = ARTIST_MOVEMENTS[artist.qid];
  if (pinned) return pinned;
  for (const [rule, movement] of MOVEMENT_RULES)
    if (artist.movements.some((label) => rule.test(label))) return movement;
  return fallbackMovement(artist);
}

const AP_BY_QID = new Map(
  AP_ART_HISTORY.filter((entry) => entry.qid).map((e) => [e.qid, e.n])
);

/** The AP number a work matches, by pinned QID or by title and artist. */
function apNumber(qid: string, title: string, artist: string): number | null {
  const pinned = AP_BY_QID.get(qid);
  if (pinned) return pinned;
  const t = fold(title);
  const a = fold(artist);
  for (const entry of AP_ART_HISTORY) {
    if (entry.qid) continue;
    const want = fold(entry.title);
    if (
      (t.includes(want) || (t.length > 8 && want.includes(t))) &&
      a.includes(lastWord(entry.artist))
    )
      return entry.n;
  }
  return null;
}

/** Turns the raw pool into scored candidates, and says why the rest were left out. */
export function score(
  pool: PoolWork[],
  creators: Record<string, Creator>,
  highlights: Highlights
): { candidates: Candidate[]; rejected: Rejection[] } {
  const { apBonus, highlightBonus, diedBy, madeBy } = ART_QUIZ_SCORING;
  const met = new Set(highlights.met);
  const aic = new Set(highlights.aic);
  const cma = new Set(highlights.cma);
  const candidates: Candidate[] = [];
  const rejected: Rejection[] = [];
  const apSeen = new Set<number>();
  // Highest sitelinks first, so an AP entry goes to its best-known match.
  for (const work of [...pool].sort((a, b) => b.sitelinks - a.sitelinks)) {
    const title = work.title;
    const creatorIds = [...new Set(work.creators.map((c) => c.qid))];
    const artist =
      creatorIds.length === 1 ? creators[creatorIds[0] ?? ""] : undefined;
    const reject = (reason: string) =>
      rejected.push({
        qid: work.qid,
        title,
        artist:
          artist?.name ??
          creatorIds.map((id) => creators[id]?.name ?? id).join(" & "),
        score: work.sitelinks,
        reason,
      });
    if (!title || /^Q\d+$/.test(title)) {
      reject("no English title");
      continue;
    }
    if (!artist) {
      reject("more than one creator");
      continue;
    }
    if (work.creators.some((c) => c.qualified)) {
      reject("attributed, workshop or follower");
      continue;
    }
    if (!artist.human || /anonymous|unknown|master of/i.test(artist.name)) {
      reject("no named artist");
      continue;
    }
    // US public domain: works made by `madeBy` are public domain regardless of
    // when the artist died. Otherwise fall back to `artist.died <= diedBy`.
    const usPublicDomainByDate = work.year !== null && work.year <= madeBy;
    if (!usPublicDomainByDate) {
      if (artist.died === null) {
        reject("artist's death year unknown");
        continue;
      }
      if (artist.died > diedBy) {
        reject(
          work.year !== null
            ? `in copyright: made ${work.year}, artist died ${artist.died}`
            : `in copyright: artist died ${artist.died}`
        );
        continue;
      }
    }
    let ap = apNumber(work.qid, title, artist.name);
    if (ap !== null && apSeen.has(ap)) ap = null;
    if (ap !== null) apSeen.add(ap);
    const highlight =
      (work.met !== null && met.has(work.met)) ||
      (work.aic !== null && aic.has(work.aic)) ||
      (work.cma !== null && cma.has(work.cma));
    candidates.push({
      qid: work.qid,
      title,
      artist,
      movement: movementOf(artist),
      year: work.year,
      collection: work.collection,
      sitelinks: work.sitelinks,
      ap,
      highlight,
      score:
        work.sitelinks +
        (ap !== null ? apBonus : 0) +
        (highlight ? highlightBonus : 0),
      work,
    });
  }
  candidates.sort((a, b) => b.score - a.score || b.sitelinks - a.sitelinks);
  return { candidates, rejected };
}

const STUDY =
  /\b(study for|studies for|sketch for|copy after|copy of|replica|detail of)\b|^(study|sketch)\b/i;

/** "The Scream (1910)" and "The Scream, version 2" are the same picture. */
export const titleKey = (title: string) =>
  fold(
    title.replace(/\(.*?\)/g, "").replace(/\b(i{1,3}|iv|v|\d+)$/i, "")
  ).replace(/^the /, "");

export const isStudy = (title: string) => STUDY.test(title);
