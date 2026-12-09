// Rebuilds the art quiz canon. Ranks every attributed artwork on Wikidata by
// fame (sitelinks), the AP Art History list and museum highlight flags, then
// takes the top works under the rules in config/artQuiz.ts, each with a
// public-domain image: the museum's CC0 file first, a Commons PD file second.
//
//   pnpm art:sync          rebuild (reuses cached API responses for a day)
//   pnpm art:sync --fresh  refetch everything
//
// Writes public/data/art-quiz.json and data/art-quiz-canon.csv, and exits
// non-zero if any chosen image fails to load.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  ADDS,
  BLOCKLIST,
  ART_QUIZ_SCORING,
  CUTS,
  MOVEMENT_FLOORS,
  MOVEMENTS,
  CREDITS,
  TITLES,
  WIDE_RATIO,
  type ArtWork,
} from "../config/artQuiz";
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
import { pool, USER_AGENT } from "./artQuiz/http";
import { screenWorks } from "./artQuiz/nsfw";
import { fetchHighlights, fetchMuseumImages } from "./artQuiz/museums";
import { fetchCreators, fetchPool, fetchWorksBy } from "./artQuiz/wikidata";

const CACHE =
  process.env.ART_QUIZ_CACHE ?? path.join(os.tmpdir(), "art-quiz-cache");
// Commons refuses to thumbnail JPEGs that decode to more than 512 MiB.
const MAX_THUMBNAIL_PIXELS = 150_000_000;
// A handscroll pans at about 26rem high, so a rendition lower than this blurs.
const MIN_PAN_HEIGHT = 360;
const DAY = 24 * 60 * 60 * 1000;
const fresh = process.argv.includes("--fresh");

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

type Accepted = Candidate & {
  image: string;
  ratio: number;
  source: ArtWork["source"];
  sourceUrl: string;
};
type ImageResult =
  | (Pick<Accepted, "image" | "source" | "sourceUrl"> & { ratio?: number })
  | { reason: string };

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
  const accepted: Accepted[] = [];
  const inQids = new Set<string>();
  const perArtist = new Map<string, number>();
  const perMovement = new Map<string, number>();
  const seenTitles = new Set<string>();
  const images = new Map<string, ImageResult>();
  const lone = new Set<string>();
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
                    image: file.image,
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
        own ??
          (c.year !== null && c.year > madeBy
            ? {
                reason: `made ${c.year}, after ${madeBy}, and no museum CC0 image`,
              }
            : best(c))
      );
    }
    // Nothing nude gets in: screen every image that is still a candidate.
    const open = need.flatMap((c) => {
      const got = images.get(c.qid);
      return got && !("reason" in got)
        ? [{ qid: c.qid, image: got.image }]
        : [];
    });
    const screens = await screenWorks(open, CACHE);
    for (const { qid } of open) {
      const got = images.get(qid);
      const screen = screens[qid];
      if (!got || "reason" in got || !screen) continue;
      images.set(
        qid,
        screen.reason
          ? { reason: screen.reason }
          : { ...got, ratio: screen.ratio }
      );
    }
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
    const blocked = BLOCKLIST[c.qid];
    if (blocked) {
      reject(`nsfw: manual (${blocked})`);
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
    accepted.push({ ...c, ...image, ratio: image.ratio ?? 1 });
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
      accepted.splice(accepted.indexOf(a), 1);
      inQids.delete(a.qid);
      seenTitles.delete(`${a.artist.qid}|${titleKey(a.title)}`);
      perArtist.delete(a.artist.qid);
      perMovement.set(a.movement, (perMovement.get(a.movement) ?? 1) - 1);
      lone.add(a.artist.qid);
      reasons.set(a.qid, {
        qid: a.qid,
        title: a.title,
        artist: a.artist.name,
        score: a.score,
        reason: `only work by its artist, scored under ${singleWorkScore}`,
      });
    }
    await fill(candidates, () => accepted.length >= target);
  }
  accepted.sort((a, b) => b.score - a.score || b.sitelinks - a.sitelinks);
  console.log(`${images.size} images checked`);

  await verifyImages(accepted);
  writeOutputs(accepted, [...rejected, ...reasons.values()]);
  report(accepted);
}

async function verifyImages(accepted: Accepted[]) {
  const broken: string[] = [];
  await pool(accepted, 3, async (work) => {
    let res: Response | null = null;
    for (let attempt = 0; attempt < 6 && !res?.ok; attempt++) {
      if (attempt)
        await new Promise((done) => setTimeout(done, 4000 * attempt));
      res = await fetch(work.image, {
        method: "HEAD",
        headers: { "User-Agent": USER_AGENT },
      }).catch(() => null);
    }
    const type = res?.headers.get("content-type") ?? "";
    if (!res?.ok || !type.startsWith("image/"))
      broken.push(
        `${work.qid} ${work.title}: ${res?.status ?? "no response"} ${work.image}`
      );
  });
  if (broken.length) {
    console.error(
      `${broken.length} images failed to load:\n${broken.join("\n")}`
    );
    process.exit(1);
  }
}

const csvCell = (value: string | number | null) => {
  const text = value === null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

function writeOutputs(accepted: Accepted[], rejected: Rejection[]) {
  const manifest: ArtWork[] = accepted.map((w) => ({
    id: w.qid,
    title: w.title,
    artist: w.artist.name,
    date: w.year === null ? "" : w.year < 0 ? `${-w.year} BCE` : String(w.year),
    movement: w.movement,
    // "Department of Paintings of the Louvre" reads as "Louvre".
    collection: w.collection.replace(/^Department of .+ of the /, ""),
    source: w.source,
    sourceUrl: w.sourceUrl,
    image: w.image,
    ratio: Math.round(w.ratio * 100) / 100,
  }));
  fs.writeFileSync(ART_QUIZ_JSON, `${JSON.stringify(manifest, null, 1)}\n`);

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
    "image",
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
        (r.score >= floor || /^(nsfw|cut)/.test(r.reason)) &&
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
