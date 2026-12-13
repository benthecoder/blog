// Rebuilds the art quiz canon. Ranks every attributed artwork on Wikidata by
// fame (sitelinks), the AP Art History list and museum highlight flags, then
// takes the top works under the rules in scripts/artQuiz/config.ts, mirrors
// WebP renditions to Cloudflare R2, and writes public/data/quiz/art.json.
//
//   pnpm art:sync             rebuild (reuses cached API responses for a day & existing R2 images)
//   pnpm art:sync --fresh     refetch Wikidata/museum/Commons API responses
//   pnpm art:sync --reupload  re-encode and overwrite R2 WebP renditions
import "./lib/loadEnv";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { QuizDeckSchema, WIDE_RATIO, type QuizItem } from "../app/quiz/quiz";
import { ART_QUIZ_CANON_CSV, ART_QUIZ_JSON } from "../config/paths";
import {
  isStudy,
  movementOf,
  score,
  titleKey,
  type Candidate,
  type Rejection,
} from "./artQuiz/canon";
import {
  fetchCommonsFiles,
  fetchRepresentations,
  type CommonsFile,
} from "./artQuiz/commons";
import {
  ADDS,
  ART_QUIZ_SCORING,
  CREDITS,
  CUTS,
  MOVEMENTS,
  MOVEMENT_FLOORS,
  PAN_START,
  READS_RIGHT_TO_LEFT,
  SOURCE_LABEL,
  TITLES,
  type ArtSource,
} from "./artQuiz/config";
import { fetchWorkDetails, type WorkDetail } from "./artQuiz/details";
import { fetchHighlights, fetchMuseumImages } from "./artQuiz/museums";
import { mirrorQuizImages } from "./artQuiz/r2";
import { fetchCreators, fetchPool, fetchWorksBy } from "./artQuiz/wikidata";

const CACHE =
  process.env.ART_QUIZ_CACHE ?? path.join(os.tmpdir(), "art-quiz-cache");
// Commons refuses to thumbnail JPEGs that decode to more than 512 MiB.
const MAX_THUMBNAIL_PIXELS = 150_000_000;
// A handscroll pans at about 26rem high, so a rendition lower than this blurs.
const MIN_PAN_HEIGHT = 360;
const DAY = 24 * 60 * 60 * 1000;
const fresh = process.argv.includes("--fresh");
const reupload = process.argv.includes("--reupload");

async function cached<T>(name: string, load: () => Promise<T>): Promise<T> {
  const file = path.join(CACHE, `${name}.json`);
  if (
    !fresh &&
    fs.existsSync(file) &&
    Date.now() - fs.statSync(file).mtimeMs < DAY
  )
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  console.log(`fetching ${name}`);
  const value = await load();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
  return value;
}

type ResolvedSource = {
  sourceImage: string;
  source: ArtSource;
  sourceUrl: string;
};
type ImageResult = ResolvedSource | { reason: string };

type Accepted = Candidate &
  ResolvedSource &
  WorkDetail & {
    image: string;
    tile: string;
    ratio: number;
  };

/** Drops the catalogue tails museums add to titles: series and manuscript
 * names, sitters' life dates, and medium notes. */
function shortTitle(title: string): string {
  return title
    .replace(
      /,? (from the series|from|page from( a manuscript of)?|folio from)\b.*$/i,
      ""
    )
    .replace(/: folio from\b.*$/i, "")
    .replace(/,? a colou?r woodblock print$/i, "")
    .replace(/ \([^()]*\d{4}[^()]*\)/g, "")
    .trim();
}

async function main() {
  const {
    target,
    artistCap,
    sitelinkFloor,
    madeBy,
    minCommonsPx,
    singleWorkScore,
    diedBy,
  } = ART_QUIZ_SCORING;

  const highlights = await cached("highlights", fetchHighlights);
  const famous = await cached("pool", () =>
    fetchPool(sitelinkFloor, highlights)
  );
  const found = await cached("creators", () =>
    fetchCreators([
      ...new Set(famous.flatMap((w) => w.creators.map((c) => c.qid))),
    ])
  );

  // Floored traditions also draw on their artists' less-linked works, since
  // Wikipedia covers them thinly.
  const floored = new Set<string>(Object.keys(MOVEMENT_FLOORS));
  const traditionArtists = Object.values(found)
    .filter(
      (c) =>
        c.human &&
        c.died !== null &&
        c.died <= diedBy &&
        floored.has(movementOf(c))
    )
    .map((c) => c.qid);
  const seen = new Set(famous.map((w) => w.qid));
  const more = await cached("traditions", () =>
    fetchWorksBy(traditionArtists, 1)
  );
  const works = [...famous, ...more.filter((w) => !seen.has(w.qid))];
  for (const work of works) {
    work.title = TITLES[work.qid] ?? shortTitle(work.title);
    const credit = CREDITS[work.qid];
    if (credit) work.creators = work.creators.filter((c) => c.qid === credit);
  }
  const creatorIds = [
    ...new Set(works.flatMap((w) => w.creators.map((c) => c.qid))),
  ];
  const missing = creatorIds.filter((id) => !found[id]);
  const creators = {
    ...found,
    ...(await cached("creators-more", () => fetchCreators(missing))),
  };
  console.log(
    `${works.length} works, ${creatorIds.length} creators in the pool`
  );

  const { candidates, rejected } = score(works, creators, highlights);
  const reasons = new Map<string, Rejection>();
  const accepted: (Candidate & ResolvedSource)[] = [];
  const inQids = new Set<string>();
  const perArtist = new Map<string, number>();
  const perMovement = new Map<string, number>();
  const seenTitles = new Set<string>();
  const images = new Map<string, ImageResult>();
  const lone = new Set<string>();
  const failedMirrors = new Set<string>();

  // Kept across runs: one Commons search per work is the slowest lookup.
  const repFile = path.join(CACHE, "representations.json");
  const repCache: Record<string, string[]> = fs.existsSync(repFile)
    ? (JSON.parse(fs.readFileSync(repFile, "utf8")) as Record<string, string[]>)
    : {};

  // Images are looked up a batch at a time, only for works that could make the cut.
  async function resolve(batch: Candidate[]) {
    const need = batch.filter((c) => !images.has(c.qid));
    if (!need.length) return;
    const [museum, commons] = await Promise.all([
      fetchMuseumImages({
        met: need.flatMap((c) => (c.work.met ? [c.work.met] : [])),
        aic: need.flatMap((c) => (c.work.aic ? [c.work.aic] : [])),
        cma: need.flatMap((c) => (c.work.cma ? [c.work.cma] : [])),
      }),
      fetchCommonsFiles(
        need.flatMap((c) => (c.work.file ? [c.work.file] : []))
      ),
    ]);
    const usable = (file: CommonsFile | undefined): ImageResult =>
      !file
        ? { reason: "no image" }
        : !file.publicDomain
          ? { reason: `Commons licence: ${file.licence || "none"}` }
          : file.width * file.height > MAX_THUMBNAIL_PIXELS
            ? { reason: "Commons original too large to thumbnail" }
            : Math.max(file.width, file.height) < minCommonsPx
              ? { reason: `image too small (${file.width}×${file.height})` }
              : file.width / file.height > WIDE_RATIO &&
                  file.imageHeight < MIN_PAN_HEIGHT
                ? {
                    reason: `handscroll served only ${file.imageHeight}px high`,
                  }
                : {
                    sourceImage: file.image,
                    source: "commons",
                    sourceUrl: file.page,
                  };
    // When P18 can't be used, try the other Commons files that reproduce the work.
    const fallback = need.filter((c) => {
      const own =
        museum[`met:${c.work.met}`] ||
        museum[`aic:${c.work.aic}`] ||
        museum[`cma:${c.work.cma}`];
      return (
        !own &&
        "reason" in usable(c.work.file ? commons[c.work.file] : undefined)
      );
    });
    const ask = fallback.map((c) => c.qid).filter((id) => !(id in repCache));
    if (ask.length) {
      Object.assign(repCache, await fetchRepresentations(ask));
      fs.mkdirSync(CACHE, { recursive: true });
      fs.writeFileSync(repFile, JSON.stringify(repCache));
    }
    const reps = repCache;
    const repFiles = await fetchCommonsFiles([
      ...new Set(Object.values(reps).flat()),
    ]);
    const best = (c: Candidate): ImageResult => {
      const first = usable(c.work.file ? commons[c.work.file] : undefined);
      if (!("reason" in first)) return first;
      // Tiles, details and studies show only part of the work, or another one.
      const options = (reps[c.qid] ?? [])
        .filter(
          (name) =>
            !/-x\d+-y\d+\.\w+$|detail|crop|[ée]tude|study|sketch/i.test(name)
        )
        .map((name) => repFiles[name])
        .filter(
          (file): file is CommonsFile => !!file && !("reason" in usable(file))
        )
        .sort((a, b) => b.width * b.height - a.width * a.height);
      return options[0] ? usable(options[0]) : first;
    };
    for (const c of need) {
      const own =
        (c.work.met && museum[`met:${c.work.met}`]) ||
        (c.work.aic && museum[`aic:${c.work.aic}`]) ||
        (c.work.cma && museum[`cma:${c.work.cma}`]) ||
        null;
      images.set(
        c.qid,
        own
          ? {
              sourceImage: own.image,
              source: own.source,
              sourceUrl: own.sourceUrl,
            }
          : c.year !== null && c.year > madeBy
            ? {
                reason: `made ${c.year}, after ${madeBy}, and no museum CC0 image`,
              }
            : best(c)
      );
    }
  }

  function dropAccepted(a: Candidate & ResolvedSource, reason: string) {
    const idx = accepted.indexOf(a);
    if (idx >= 0) accepted.splice(idx, 1);
    inQids.delete(a.qid);
    seenTitles.delete(`${a.artist.qid}|${titleKey(a.title)}`);
    const nextArtistCount = (perArtist.get(a.artist.qid) ?? 1) - 1;
    if (nextArtistCount <= 0) perArtist.delete(a.artist.qid);
    else perArtist.set(a.artist.qid, nextArtistCount);
    perMovement.set(a.movement, (perMovement.get(a.movement) ?? 1) - 1);
    reasons.set(a.qid, {
      qid: a.qid,
      title: a.title,
      artist: a.artist.name,
      score: a.score,
      reason,
    });
  }

  function take(c: Candidate): void {
    if (inQids.has(c.qid)) return;
    const reject = (reason: string) =>
      reasons.set(c.qid, {
        qid: c.qid,
        title: c.title,
        artist: c.artist.name,
        score: c.score,
        reason,
      });
    if (failedMirrors.has(c.qid)) {
      reject("image download or decode failed");
      return;
    }
    const cut = CUTS[c.qid];
    if (cut) {
      reject(`cut: ${cut}`);
      return;
    }
    if (isStudy(c.title)) {
      reject("study, sketch or copy");
      return;
    }
    const key = `${c.artist.qid}|${titleKey(c.title)}`;
    if (seenTitles.has(key)) {
      reject("another version is already in");
      return;
    }
    if (lone.has(c.artist.qid)) {
      reject(`only work by its artist, scored under ${singleWorkScore}`);
      return;
    }
    if ((perArtist.get(c.artist.qid) ?? 0) >= artistCap) {
      reject(`artist cap (${artistCap})`);
      return;
    }
    const image = images.get(c.qid);
    if (!image || "reason" in image) {
      reject(image?.reason ?? "no image");
      return;
    }
    reasons.delete(c.qid);
    accepted.push({ ...c, ...image });
    inQids.add(c.qid);
    seenTitles.add(key);
    perArtist.set(c.artist.qid, (perArtist.get(c.artist.qid) ?? 0) + 1);
    perMovement.set(c.movement, (perMovement.get(c.movement) ?? 0) + 1);
  }

  async function fill(list: Candidate[], done: () => boolean) {
    for (let i = 0; i < list.length && !done(); i += 150) {
      const batch = list.slice(i, i + 150);
      await resolve(batch);
      for (const c of batch) {
        if (done()) break;
        take(c);
      }
    }
  }

  const adds = new Set(ADDS);
  await fill(
    candidates.filter((c) => adds.has(c.qid)),
    () => false
  );
  // Traditions that sitelinks underrate get their own best first.
  for (const [movement, n] of Object.entries(MOVEMENT_FLOORS))
    await fill(
      candidates.filter((c) => c.movement === movement),
      () => (perMovement.get(movement) ?? 0) >= (n ?? 0)
    );
  await fill(candidates, () => accepted.length >= target);

  // An artist with one work needs a famous one; otherwise the slot goes to
  // the next work, until the list settles.
  for (let round = 0; round < 30; round++) {
    const drop = accepted.filter(
      (a) =>
        perArtist.get(a.artist.qid) === 1 &&
        a.score < singleWorkScore &&
        !floored.has(a.movement) &&
        !adds.has(a.qid)
    );
    if (!drop.length) break;
    for (const a of drop) {
      lone.add(a.artist.qid);
      dropAccepted(
        a,
        `only work by its artist, scored under ${singleWorkScore}`
      );
    }
    await fill(candidates, () => accepted.length >= target);
  }

  // Mirror accepted images to R2. If any source fails to download/decode,
  // drop it and refill from the next highest-scoring candidates.
  const mirrored = new Map<
    string,
    { image: string; tile: string; ratio: number }
  >();
  for (let pass = 0; pass < 5; pass++) {
    const pending = accepted
      .filter((w) => !mirrored.has(w.qid))
      .map((w) => ({ id: w.qid, sourceUrl: w.sourceImage }));
    if (!pending.length) break;
    const batch = await mirrorQuizImages("art", pending, CACHE, reupload);
    let droppedAny = false;
    for (const work of accepted.slice()) {
      if (mirrored.has(work.qid)) continue;
      const got = batch.get(work.qid);
      if (got) {
        mirrored.set(work.qid, got);
      } else {
        failedMirrors.add(work.qid);
        dropAccepted(work, "image download or decode failed");
        droppedAny = true;
      }
    }
    if (!droppedAny) break;
    await fill(candidates, () => accepted.length >= target);
  }

  const details = await fetchWorkDetails(
    accepted.map((w) => ({
      qid: w.qid,
      met: w.work.met,
      aic: w.work.aic,
      cma: w.work.cma,
    })),
    CACHE,
    fresh
  );

  const finalWorks: Accepted[] = accepted
    .map((w) => {
      const m = mirrored.get(w.qid);
      if (!m) throw new Error(`Missing mirrored image for ${w.qid}`);
      return { ...w, ...m, ...details[w.qid] };
    })
    .sort((a, b) => b.score - a.score || b.sitelinks - a.sitelinks);

  console.log(`${images.size} candidate images resolved`);
  writeOutputs(finalWorks, [...rejected, ...reasons.values()]);
  report(finalWorks);
}

const csvCell = (value: string | number | null) => {
  const text = value === null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

function writeOutputs(accepted: Accepted[], rejected: Rejection[]) {
  const manifest: QuizItem[] = accepted.map((w) => {
    const date =
      w.year === null ? "" : w.year < 0 ? `${-w.year} BCE` : String(w.year);
    // "Department of Paintings of the Louvre" reads as "Louvre".
    const collection = w.collection.replace(/^Department of .+ of the /, "");
    const meta = [date, collection].filter(Boolean).join(", ");
    const rtl = READS_RIGHT_TO_LEFT.includes(w.movement);
    const start = PAN_START[w.qid];
    const pan =
      w.ratio > WIDE_RATIO
        ? {
            ...(rtl ? { rtl: true } : {}),
            ...(start !== undefined ? { start } : {}),
          }
        : undefined;

    return {
      id: w.qid,
      title: w.title,
      answer: w.artist.name,
      group: w.movement,
      image: w.image,
      tile: w.tile,
      ratio: w.ratio,
      ...(meta ? { meta } : {}),
      ...(w.medium ? { medium: w.medium } : {}),
      ...(w.dimensions ? { dimensions: w.dimensions } : {}),
      ...(w.note ? { note: w.note } : {}),
      sourceLabel: SOURCE_LABEL[w.source],
      sourceUrl: w.sourceUrl,
      ...(pan && Object.keys(pan).length > 0 ? { pan } : {}),
    };
  });

  // Validate the generated deck against the runtime schema at the boundary.
  QuizDeckSchema.parse(manifest);

  fs.mkdirSync(path.dirname(ART_QUIZ_JSON), { recursive: true });
  fs.writeFileSync(ART_QUIZ_JSON, `${JSON.stringify(manifest)}\n`);

  const floor = Math.min(...accepted.map((w) => w.score));
  const header = [
    "rank",
    "status",
    "score",
    "sitelinks",
    "ap",
    "highlight",
    "title",
    "artist",
    "year",
    "movement",
    "collection",
    "source",
    "wikidata",
  ];
  const rows = accepted.map((w, i) => [
    i + 1,
    "in",
    w.score,
    w.sitelinks,
    w.ap,
    w.highlight ? "yes" : "",
    w.title,
    w.artist.name,
    w.year,
    w.movement,
    w.collection,
    w.source,
    w.qid,
  ]);
  const out = rejected
    .filter(
      (r) =>
        (r.score >= floor || r.reason.startsWith("cut")) &&
        !accepted.some((a) => a.qid === r.qid)
    )
    .sort((a, b) => b.score - a.score)
    .map((r) => [
      "",
      `out: ${r.reason}`,
      r.score,
      "",
      "",
      "",
      r.title,
      r.artist,
      "",
      "",
      "",
      "",
      r.qid,
    ]);
  fs.mkdirSync(path.dirname(ART_QUIZ_CANON_CSV), { recursive: true });
  fs.writeFileSync(
    ART_QUIZ_CANON_CSV,
    [header, ...rows, ...out]
      .map((row) => row.map(csvCell).join(","))
      .join("\n") + "\n"
  );
}

function report(accepted: Accepted[]) {
  const count = (key: (w: Accepted) => string) => {
    const m = new Map<string, number>();
    for (const w of accepted) m.set(key(w), (m.get(key(w)) ?? 0) + 1);
    return m;
  };
  const movements = count((w) => w.movement);
  console.log(
    `\n${accepted.length} works by ${count((w) => w.artist.qid).size} artists`
  );
  for (const m of MOVEMENTS) console.log(`  ${m}: ${movements.get(m) ?? 0}`);
  console.log(
    `  sources: ${[...count((w) => w.source)].map(([k, v]) => `${k} ${v}`).join(", ")}`
  );
}

void main();
