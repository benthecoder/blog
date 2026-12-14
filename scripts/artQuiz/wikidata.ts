import { chunk, fetchJson } from "./http";

const ENDPOINT = "https://query.wikidata.org/sparql";
const ENTITY = "http://www.wikidata.org/entity/";

/** Painting, then print, woodcut, woodblock print, etching, drawing, hanging
 * scroll, handscroll, miniature, emakimono, folding screen, nishiki-e, mural,
 * fresco, fresco painting and artwork series (The Scream, Water Lilies). */
const PAINTING = "wd:Q3305213";
const OTHER_TYPES =
  "wd:Q11060274 wd:Q18219090 wd:Q28913685 wd:Q18218093 wd:Q93184 wd:Q2188827 wd:Q5647631 wd:Q282129 wd:Q1190781 wd:Q1144689 wd:Q1683337 wd:Q219423 wd:Q134194 wd:Q22669139 wd:Q18573970";

type Row = Record<string, string | undefined>;

export async function sparql(query: string): Promise<Row[]> {
  const json = (await fetchJson(ENDPOINT, {
    method: "POST",
    body: new URLSearchParams({ query }),
    headers: {
      Accept: "application/sparql-results+json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
  })) as { results: { bindings: Record<string, { value: string }>[] } };
  return json.results.bindings.map((binding) =>
    Object.fromEntries(
      Object.entries(binding).map(([key, { value }]) => [key, value])
    )
  );
}

const qid = (uri: string) => uri.replace(ENTITY, "");
const values = (ids: readonly string[]) =>
  ids.map((id) => `wd:${id}`).join(" ");
const isQid = (label: string) => /^Q\d+$/.test(label);

function yearOf(value: string | undefined): number | null {
  const match = value?.match(/^(-?\d+)-/);
  return match?.[1] ? Number(match[1]) : null;
}

export type PoolWork = {
  qid: string;
  title: string;
  sitelinks: number;
  creators: { qid: string; qualified: boolean }[];
  year: number | null;
  collection: string;
  /** Commons file name from P18. */
  file: string | null;
  met: string | null;
  aic: string | null;
  cma: string | null;
};

/** Explicit depicts (P180) and genre (P136) items excluded at pool fetch time:
 * vulva, pubic hair, female genitalia, human penis, erotica, shunga, erotic art. */
const EXCLUDED_SUBJECTS =
  "wd:Q219223 wd:Q429795 wd:Q10695 wd:Q4618 wd:Q192920 wd:Q579787 wd:Q182116";

/** Every attributed artwork of the types above with at least `floor` sitelinks. */
export async function fetchPool(
  floor: number,
  extra: {
    met: readonly string[];
    aic: readonly string[];
    cma: readonly string[];
  }
): Promise<PoolWork[]> {
  // Two passes keep each query under the 60s limit: a lean scan for ids and
  // sitelinks, then creators and details for those ids in batches.
  const works = new Map<string, PoolWork>();
  for (const types of [PAINTING, OTHER_TYPES]) {
    const rows = await sparql(`SELECT ?w ?sl WHERE {
      VALUES ?type { ${types} }
      ?w wdt:P31 ?type ; wikibase:sitelinks ?sl .
      FILTER(?sl >= ${floor})
      FILTER NOT EXISTS {
        VALUES ?excluded { ${EXCLUDED_SUBJECTS} }
        ?w wdt:P180|wdt:P136 ?excluded .
      }
    }`);
    for (const row of rows) {
      if (!row.w) continue;
      const id = qid(row.w);
      works.set(id, {
        qid: id,
        title: "",
        sitelinks: Number(row.sl),
        creators: [],
        year: null,
        collection: "",
        file: null,
        met: null,
        aic: null,
        cma: null,
      });
    }
  }
  console.log(`  ${works.size} works with ${floor}+ sitelinks`);
  // Museum highlights come in whatever their sitelinks, since museums rate
  // traditions that Wikipedia coverage underrates.
  const add = (row: Row) => {
    if (!row.w || works.has(qid(row.w))) return;
    works.set(qid(row.w), {
      qid: qid(row.w),
      title: "",
      sitelinks: Number(row.sl),
      creators: [],
      year: null,
      collection: "",
      file: null,
      met: null,
      aic: null,
      cma: null,
    });
  };
  for (const [prop, ids] of [
    ["P3634", extra.met],
    ["P4610", extra.aic],
    ["P11110", extra.cma],
  ] as const)
    for (const batch of chunk(ids, 300)) {
      const rows = await sparql(`SELECT ?w ?sl WHERE {
        VALUES ?id { ${batch.map((id) => JSON.stringify(id)).join(" ")} }
        VALUES ?type { ${PAINTING} ${OTHER_TYPES} }
        ?w wdt:${prop} ?id ; wdt:P31 ?type ; wikibase:sitelinks ?sl .
      }`);
      rows.forEach(add);
    }
  console.log(`  ${works.size} with museum highlights`);
  await addDetails(works);
  return [...works.values()].filter((w) => w.creators.length > 0);
}

/** Works of the types above by these artists with at least `floor` sitelinks. */
export async function fetchWorksBy(
  creators: readonly string[],
  floor: number
): Promise<PoolWork[]> {
  const works = new Map<string, PoolWork>();
  for (const batch of chunk(creators, 100)) {
    const rows = await sparql(`SELECT DISTINCT ?w ?sl WHERE {
      VALUES ?c { ${values(batch)} }
      VALUES ?type { ${PAINTING} ${OTHER_TYPES} }
      ?w wdt:P170 ?c ; wdt:P31 ?type ; wikibase:sitelinks ?sl .
      FILTER(?sl >= ${floor})
    }`);
    for (const row of rows)
      if (row.w) works.set(qid(row.w), blank(qid(row.w), Number(row.sl)));
  }
  await addDetails(works);
  return [...works.values()].filter((w) => w.creators.length > 0);
}

function blank(id: string, sitelinks: number): PoolWork {
  return {
    qid: id,
    title: "",
    sitelinks,
    creators: [],
    year: null,
    collection: "",
    file: null,
    met: null,
    aic: null,
    cma: null,
  };
}

/** Fills in creators, title, year, image and museum ids, 200 works a query. */
async function addDetails(works: Map<string, PoolWork>): Promise<void> {
  for (const batch of chunk([...works.keys()], 200)) {
    const rows =
      await sparql(`SELECT ?w ?wLabel ?c ?attr ?inception ?img ?met ?aic ?cma ?collLabel WHERE {
      VALUES ?w { ${values(batch)} }
      OPTIONAL { ?w p:P170 ?cs . ?cs ps:P170 ?c . OPTIONAL { ?cs pq:P5102 ?attr } }
      OPTIONAL { ?w wdt:P571 ?inception }
      OPTIONAL { ?w wdt:P18 ?img }
      OPTIONAL { ?w wdt:P3634 ?met }
      OPTIONAL { ?w wdt:P4610 ?aic }
      OPTIONAL { ?w wdt:P11110 ?cma }
      OPTIONAL { ?w wdt:P195 ?coll }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
    }`);
    for (const row of rows) {
      const work = row.w ? works.get(qid(row.w)) : undefined;
      if (!work) continue;
      if (row.c) {
        const creator = qid(row.c);
        const known = work.creators.find((c) => c.qid === creator);
        if (known) known.qualified ||= Boolean(row.attr);
        else work.creators.push({ qid: creator, qualified: Boolean(row.attr) });
      }
      if (!work.title && row.wLabel && !isQid(row.wLabel))
        work.title = row.wLabel;
      work.year ??= yearOf(row.inception);
      work.file ??= row.img
        ? decodeURIComponent(row.img.split("Special:FilePath/")[1] ?? "")
        : null;
      work.met ??= row.met ?? null;
      work.aic ??= row.aic ?? null;
      work.cma ??= row.cma ?? null;
      // The shortest collection label is the museum, not one of its departments.
      const coll = row.collLabel ?? "";
      if (
        coll &&
        !isQid(coll) &&
        (!work.collection || coll.length < work.collection.length)
      )
        work.collection = coll;
    }
  }
}

export type Creator = {
  qid: string;
  name: string;
  human: boolean;
  born: number | null;
  died: number | null;
  countries: string[];
  movements: string[];
};

export async function fetchCreators(
  qids: readonly string[]
): Promise<Record<string, Creator>> {
  const out: Record<string, Creator> = {};
  for (const batch of chunk(qids.filter(isQid), 150)) {
    const rows =
      await sparql(`SELECT ?c ?cLabel ?human ?birth ?death ?countryLabel ?movLabel WHERE {
      VALUES ?c { ${values(batch)} }
      BIND(EXISTS { ?c wdt:P31 wd:Q5 } AS ?human)
      OPTIONAL { ?c wdt:P569 ?birth }
      OPTIONAL { ?c wdt:P570 ?death }
      OPTIONAL { ?c wdt:P27 ?country }
      OPTIONAL { ?c wdt:P135 ?mov }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
    }`);
    for (const row of rows) {
      if (!row.c) continue;
      const id = qid(row.c);
      const creator: Creator = out[id] ?? {
        qid: id,
        name: row.cLabel ?? id,
        human: row.human === "true",
        born: null,
        died: null,
        countries: [],
        movements: [],
      };
      creator.born ??= yearOf(row.birth);
      creator.died ??= yearOf(row.death);
      if (row.countryLabel && !creator.countries.includes(row.countryLabel))
        creator.countries.push(row.countryLabel);
      if (row.movLabel && !creator.movements.includes(row.movLabel))
        creator.movements.push(row.movLabel);
      out[id] = creator;
    }
  }
  return out;
}
