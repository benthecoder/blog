import fs from "node:fs";
import path from "node:path";
import { chunk, fetchJson, pool } from "./http";
import { sparql } from "./wikidata";

export type WorkDetail = {
  medium?: string;
  dimensions?: string;
  note?: string;
};

const AIC = "https://api.artic.edu/api/v1/artworks";
const MET = "https://collectionapi.metmuseum.org/public/collection";
const CMA = "https://openaccess-api.clevelandart.org/api/artworks";
const AIC_HEADERS = {
  "AIC-User-Agent": "bneo.xyz art quiz (https://bneo.xyz)",
};

const MAX_NOTE_CHARS = 280;

function stripHtml(text: string): string {
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&ndash;|&#8211;/g, "–")
    .replace(/&mdash;|&#8212;/g, "—")
    .replace(/\s+/g, " ")
    .trim();
}

/** Cleans a museum wall note or Wikipedia lead into 1–2 concise sentences. */
export function cleanNote(raw: string): string | undefined {
  const plain = stripHtml(raw)
    // Drop foreign-language / pronunciation parentheticals in Wikipedia leads.
    .replace(
      /\s*\([^()]{0,120}(?:pronounced|IPA|\/[^/]+\/|Italian:|French:|German:|Dutch:|Spanish:|Japanese:|Chinese:|Russian:)[^()]*\)/gi,
      ""
    )
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length < 25) return undefined;

  const sentences = plain.match(/[^.!?]+[.!?]+(?:\s|$)/g);
  if (!sentences || sentences.length === 0) {
    return plain.length <= MAX_NOTE_CHARS
      ? plain
      : `${plain.slice(0, MAX_NOTE_CHARS - 1).trimEnd()}…`;
  }

  let out = sentences[0]!.trim();
  if (
    sentences[1] &&
    out.length < 150 &&
    out.length + 1 + sentences[1].trim().length <= MAX_NOTE_CHARS
  ) {
    out = `${out} ${sentences[1].trim()}`;
  }
  if (out.length > MAX_NOTE_CHARS) {
    out = `${out.slice(0, MAX_NOTE_CHARS - 1).trimEnd()}…`;
  }
  return out;
}

function formatCm(meters: number): string {
  const cm = Math.round(meters * 1000) / 10;
  return Number.isInteger(cm) ? String(cm) : cm.toFixed(1);
}

function formatMedium(materials: string[]): string | undefined {
  const unique = [
    ...new Set(
      materials
        .map((m) => m.trim().toLowerCase())
        .filter((m) => m && !/^q\d+$/.test(m))
    ),
  ];
  if (!unique.length) return undefined;
  const paints = unique.filter((m) =>
    /oil|tempera|watercolor|watercolour|gouache|ink|fresco|pastel|acrylic|charcoal|graphite|chalk|pigment|gold|silver|enamel|crayon|pencil|distemper/.test(
      m
    )
  );
  const supports = unique.filter((m) =>
    /canvas|panel|wood|paper|silk|linen|copper|parchment|vellum|board|plaster|wall|stone|cotton|oak|poplar|walnut/.test(
      m
    )
  );
  if (paints.length && supports.length) {
    const paint = paints[0]!.replace(/\s+paint$/, "");
    const support = supports[0]!;
    return `${paint} on ${support}`;
  }
  return unique.slice(0, 3).join(", ");
}

type WikidataInfo = {
  medium?: string;
  dimensions?: string;
  enwiki?: string;
  description?: string;
};

async function fetchWikidataDetails(
  qids: readonly string[]
): Promise<Record<string, WikidataInfo>> {
  const raw = new Map<
    string,
    {
      materials: string[];
      heightM: number | null;
      widthM: number | null;
      enwiki?: string;
      description?: string;
    }
  >();

  for (const batch of chunk(qids, 120)) {
    const rows = await sparql(`SELECT ?w ?matLabel ?h ?wd ?article ?desc WHERE {
      VALUES ?w { ${batch.map((id) => `wd:${id}`).join(" ")} }
      OPTIONAL { ?w wdt:P186 ?mat }
      OPTIONAL { ?w p:P2048/psn:P2048/wikibase:quantityAmount ?h }
      OPTIONAL { ?w p:P2049/psn:P2049/wikibase:quantityAmount ?wd }
      OPTIONAL {
        ?article schema:about ?w ;
                 schema:isPartOf <https://en.wikipedia.org/> .
      }
      OPTIONAL {
        ?w schema:description ?desc .
        FILTER(LANG(?desc) = "en")
      }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    }`);

    for (const row of rows) {
      const qid = (row.w ?? "").replace(/^.*\//, "");
      if (!qid) continue;
      let entry = raw.get(qid);
      if (!entry) {
        entry = { materials: [], heightM: null, widthM: null };
        raw.set(qid, entry);
      }
      if (row.matLabel && !entry.materials.includes(row.matLabel)) {
        entry.materials.push(row.matLabel);
      }
      if (row.h && entry.heightM === null) {
        const val = Number(row.h);
        if (Number.isFinite(val) && val > 0 && val < 100) entry.heightM = val;
      }
      if (row.wd && entry.widthM === null) {
        const val = Number(row.wd);
        if (Number.isFinite(val) && val > 0 && val < 100) entry.widthM = val;
      }
      if (row.article && !entry.enwiki) {
        entry.enwiki = decodeURIComponent(
          row.article.replace(/^https:\/\/en\.wikipedia\.org\/wiki\//, "")
        ).replace(/_/g, " ");
      }
      if (row.desc && !entry.description) {
        entry.description = row.desc;
      }
    }
  }

  const out: Record<string, WikidataInfo> = {};
  for (const [qid, entry] of raw) {
    const medium = formatMedium(entry.materials);
    const dimensions =
      entry.heightM !== null && entry.widthM !== null
        ? `${formatCm(entry.heightM)} × ${formatCm(entry.widthM)} cm`
        : undefined;
    out[qid] = {
      ...(medium ? { medium } : {}),
      ...(dimensions ? { dimensions } : {}),
      ...(entry.enwiki ? { enwiki: entry.enwiki } : {}),
      ...(entry.description ? { description: entry.description } : {}),
    };
  }
  return out;
}

async function fetchWikipediaExtracts(
  titles: readonly string[]
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const unique = [...new Set(titles)];
  // MediaWiki extracts API returns up to 20 intro extracts per call.
  for (const batch of chunk(unique, 20)) {
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      prop: "extracts",
      exintro: "1",
      explaintext: "1",
      exsentences: "2",
      exlimit: "20",
      redirects: "1",
      titles: batch.join("|"),
    });
    const res = (await fetchJson(
      `https://en.wikipedia.org/w/api.php?${params}`
    ).catch(() => null)) as {
      query?: {
        normalized?: { from: string; to: string }[];
        redirects?: { from: string; to: string }[];
        pages?: Record<string, { title?: string; extract?: string }>;
      };
    } | null;

    if (!res?.query?.pages) continue;
    const byTitle = new Map<string, string>();
    for (const page of Object.values(res.query.pages)) {
      if (page.title && page.extract) byTitle.set(page.title, page.extract);
    }
    const norm = new Map(
      (res.query.normalized ?? []).map((n) => [n.from, n.to])
    );
    const redir = new Map(
      (res.query.redirects ?? []).map((r) => [r.from, r.to])
    );
    for (const requested of batch) {
      const normalized = norm.get(requested) ?? requested;
      const target = redir.get(normalized) ?? normalized;
      const extract = byTitle.get(target);
      if (extract) out[requested] = extract;
    }
  }
  return out;
}

async function fetchMuseumDetails(
  items: readonly {
    qid: string;
    met: string | null;
    aic: string | null;
    cma: string | null;
  }[]
): Promise<Record<string, WorkDetail>> {
  const out: Record<string, WorkDetail> = {};

  const aicItems = items.filter((i) => i.aic);
  for (const batch of chunk(aicItems, 100)) {
    const res = (await fetchJson(
      `${AIC}?ids=${batch.map((i) => i.aic).join(",")}&fields=id,medium_display,dimensions,short_description&limit=100`,
      { headers: AIC_HEADERS }
    ).catch(() => null)) as {
      data?: {
        id: number;
        medium_display?: string | null;
        dimensions?: string | null;
        short_description?: string | null;
      }[];
    } | null;
    const byId = new Map((res?.data ?? []).map((row) => [String(row.id), row]));
    for (const item of batch) {
      const row = byId.get(item.aic!);
      if (!row) continue;
      const note = row.short_description
        ? cleanNote(row.short_description)
        : undefined;
      const dim = row.dimensions?.split("\n")[0]?.trim();
      out[item.qid] = {
        ...(row.medium_display ? { medium: row.medium_display.trim() } : {}),
        ...(dim ? { dimensions: dim } : {}),
        ...(note ? { note } : {}),
      };
    }
  }

  const cmaItems = items.filter((i) => i.cma);
  await pool(cmaItems, 4, async (item) => {
    const res = (await fetchJson(
      `${CMA}/${encodeURIComponent(item.cma!)}`
    ).catch(() => null)) as {
      data?: {
        technique?: string | null;
        measurements?: string | null;
        wall_description?: string | null;
        did_you_know?: string | null;
      };
    } | null;
    const row = res?.data;
    if (!row) return;
    const rawNote = row.wall_description ?? row.did_you_know ?? "";
    const note = rawNote ? cleanNote(rawNote) : undefined;
    const dim = row.measurements?.split(";")[0]?.trim();
    out[item.qid] = {
      ...(row.technique ? { medium: row.technique.trim() } : {}),
      ...(dim ? { dimensions: dim } : {}),
      ...(note ? { note } : {}),
    };
  });

  const metItems = items.filter((i) => i.met && !out[i.qid]);
  await pool(metItems, 6, async (item) => {
    const row = (await fetchJson(`${MET}/v1/objects/${item.met}`).catch(
      () => null
    )) as { medium?: string; dimensions?: string } | null;
    if (!row) return;
    const dims = row.dimensions?.match(/\(([^()]*cm[^()]*)\)/)?.[1]?.trim();
    out[item.qid] = {
      ...(row.medium ? { medium: row.medium.trim() } : {}),
      ...(dims ? { dimensions: dims } : {}),
    };
  });

  return out;
}

/**
 * Fetches museum-placard metadata (medium, dimensions, 1–2 sentence note) for
 * accepted works, preferring museum curatorial descriptions (AIC/CMA) and
 * falling back to English Wikipedia summaries + Wikidata properties.
 */
export async function fetchWorkDetails(
  works: readonly {
    qid: string;
    met: string | null;
    aic: string | null;
    cma: string | null;
  }[],
  cacheDir: string,
  fresh = false
): Promise<Record<string, WorkDetail>> {
  const file = path.join(cacheDir, "work-details.json");
  const known: Record<string, WorkDetail> =
    !fresh && fs.existsSync(file)
      ? (JSON.parse(fs.readFileSync(file, "utf8")) as Record<
          string,
          WorkDetail
        >)
      : {};

  const need = works.filter((w) => !(w.qid in known));
  if (!need.length) return known;

  console.log(`fetching placard details for ${need.length} works`);
  const [wd, museum] = await Promise.all([
    fetchWikidataDetails(need.map((w) => w.qid)),
    fetchMuseumDetails(need),
  ]);

  // Only ask Wikipedia for works that didn't already get a museum wall note.
  const wikiTitles = need
    .filter((w) => !museum[w.qid]?.note && wd[w.qid]?.enwiki)
    .map((w) => wd[w.qid]!.enwiki!);
  const extracts = wikiTitles.length
    ? await fetchWikipediaExtracts(wikiTitles)
    : {};

  for (const w of need) {
    const m = museum[w.qid];
    const d = wd[w.qid];
    const wikiNote =
      d?.enwiki && extracts[d.enwiki]
        ? cleanNote(extracts[d.enwiki]!)
        : undefined;
    const note = m?.note ?? wikiNote;
    const medium = m?.medium ?? d?.medium;
    const dimensions = m?.dimensions ?? d?.dimensions;
    known[w.qid] = {
      ...(medium ? { medium } : {}),
      ...(dimensions ? { dimensions } : {}),
      ...(note ? { note } : {}),
    };
  }

  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(known));
  return known;
}
