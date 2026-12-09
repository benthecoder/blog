// Keeps nudity and erotica out of the quiz, three ways (the third is
// BLOCKLIST in config/artQuiz.ts, checked in syncArtQuiz.ts):
//   1. Wikidata says so: depicts (P180) or genre (P136) names nudity or erotica.
//   2. NudeNet, run on a small copy of every image, flags exposed breasts,
//      genitalia, buttocks or anus at a low threshold.
// Both run on every candidate; a work is out if either flags it.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { NSFW } from "../../config/artQuiz";
import { chunk } from "./http";
import { sparql } from "./wikidata";

const run = promisify(execFile);

type Subjects = { depicts: string[]; genres: string[] };
export type Screen = { reason?: string; ratio?: number };

function readJson<T>(file: string, fallback: T): T {
  return fs.existsSync(file)
    ? (JSON.parse(fs.readFileSync(file, "utf8")) as T)
    : fallback;
}

async function fetchSubjects(
  qids: readonly string[],
  file: string
): Promise<Record<string, Subjects>> {
  const known = readJson<Record<string, Subjects>>(file, {});
  const ask = qids.filter((id) => !(id in known));
  for (const batch of chunk(ask, 150)) {
    const rows = await sparql(`SELECT ?w ?pLabel ?gLabel WHERE {
      VALUES ?w { ${batch.map((id) => `wd:${id}`).join(" ")} }
      OPTIONAL { ?w wdt:P180 ?p }
      OPTIONAL { ?w wdt:P136 ?g }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
    }`);
    for (const id of batch) known[id] = { depicts: [], genres: [] };
    for (const row of rows) {
      const entry = known[(row.w ?? "").replace(/^.*\//, "")];
      if (!entry) continue;
      if (row.pLabel && !entry.depicts.includes(row.pLabel))
        entry.depicts.push(row.pLabel);
      if (row.gLabel && !entry.genres.includes(row.gLabel))
        entry.genres.push(row.gLabel);
    }
  }
  if (ask.length) fs.writeFileSync(file, JSON.stringify(known));
  return known;
}

/** A smaller copy of the image, which is all the detector needs. 960 and 843 are
 * sizes Wikimedia and the AIC's IIIF server will serve. */
const small = (url: string) =>
  url
    .replace(/\/\d+px-([^/]+)$/, "/960px-$1")
    .replace(/\/full\/\d+,\//, "/full/843,/");

type Detection = {
  width: number;
  height: number;
  hits: Record<string, number>;
};

async function detect(
  items: { id: string; url: string }[],
  dir: string
): Promise<Record<string, Detection>> {
  const input = path.join(dir, "nsfw-items.json");
  const output = path.join(dir, "nsfw-results.json");
  fs.writeFileSync(input, JSON.stringify(items));
  const python = process.env.NUDENET_PYTHON ?? "python3";
  try {
    await run(
      python,
      [
        path.join(import.meta.dirname, "nsfw.py"),
        input,
        output,
        path.join(dir, "nsfw-detections.json"),
      ],
      { maxBuffer: 64 * 1024 * 1024 }
    );
  } catch (error) {
    throw new Error(
      `the NudeNet screen failed (pip install nudenet, or set NUDENET_PYTHON): ${String(error)}`
    );
  }
  return readJson<Record<string, Detection>>(output, {});
}

/** For each work, why it was screened out, or its image's aspect ratio. */
export async function screenWorks(
  works: { qid: string; image: string }[],
  dir: string
): Promise<Record<string, Screen>> {
  if (!works.length) return {};
  fs.mkdirSync(dir, { recursive: true });
  const subjects = await fetchSubjects(
    works.map((w) => w.qid),
    path.join(dir, "subjects.json")
  );
  const detections = await detect(
    works.map((w) => ({ id: w.qid, url: small(w.image) })),
    dir
  );
  const out: Record<string, Screen> = {};
  for (const { qid } of works) {
    const why: string[] = [];
    const s = subjects[qid];
    const label = [...(s?.depicts ?? []), ...(s?.genres ?? [])].find((l) =>
      NSFW.subjects.test(l)
    );
    if (label) why.push(`Wikidata says "${label}"`);
    const seen = detections[qid];
    if (!seen) why.push("image could not be screened");
    else {
      const hit = Object.entries(NSFW.detector).find(
        ([name, min]) => (seen.hits[name] ?? 0) >= min
      );
      if (hit) why.push(`detector ${hit[0]} ${seen.hits[hit[0]]}`);
    }
    out[qid] = why.length
      ? { reason: `nsfw: ${why.join("; ")}` }
      : { ratio: seen ? seen.width / seen.height : 1 };
  }
  return out;
}
