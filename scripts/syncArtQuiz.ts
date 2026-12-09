// Regenerates public/data/art-quiz.json from the hand-picked works in
// config/artQuiz.ts. Each pick is hydrated from its museum's open-access API,
// so titles, dates and image URLs stay the museum's own.
//
//   pnpm art:sync                    rebuild the manifest
//   pnpm art:sync --discover Vermeer list candidate works to pick from
import fs from "node:fs";
import { ART_QUIZ_JSON } from "../config/paths";
import {
  ART_QUIZ_ARTISTS,
  type ArtMuseum,
  type ArtWork,
} from "../config/artQuiz";

const AIC_FIELDS =
  "id,title,artist_title,date_display,image_id,is_boosted,is_public_domain,artwork_type_title";
const AIC_HEADERS = { "AIC-User-Agent": "bneo.xyz art quiz (bneo.xyz)" };

type AicRow = {
  id: number;
  title: string;
  artist_title?: string;
  date_display?: string;
  image_id?: string;
  is_boosted?: boolean;
  is_public_domain?: boolean;
  artwork_type_title?: string;
};
type MetRow = {
  objectID: number;
  title: string;
  artistDisplayName?: string;
  objectDate?: string;
  objectURL: string;
  primaryImageSmall?: string;
  isPublicDomain?: boolean;
  isHighlight?: boolean;
  classification?: string;
  objectName?: string;
};
type CmaRow = {
  id: number;
  title: string;
  url: string;
  creation_date?: string;
  share_license_status?: string;
  highlight?: boolean;
  type?: string;
  creators?: { description?: string }[];
  images?: { web?: { url?: string } };
};

type Candidate = Omit<ArtWork, "artist"> & {
  credited: string;
  type: string;
  highlight: boolean;
};

async function getJson(
  url: string,
  headers: Record<string, string> = {}
  // oxlint-disable-next-line typescript/no-explicit-any -- museum JSON, typed by the row mappers
): Promise<any> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, { headers });
    if (res.ok) return res.json();
    if (res.status === 404) return null;
    await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
  }
  throw new Error(`gave up on ${url}`);
}

function aic(row?: AicRow): Candidate | null {
  if (!row?.image_id || !row.is_public_domain) return null;
  return {
    id: `aic-${row.id}`,
    title: row.title,
    date: row.date_display ?? "",
    museum: "Art Institute of Chicago",
    url: `https://www.artic.edu/artworks/${row.id}`,
    image: `https://www.artic.edu/iiif/2/${row.image_id}/full/1686,/0/default.jpg`,
    credited: row.artist_title ?? "",
    type: row.artwork_type_title ?? "",
    highlight: Boolean(row.is_boosted),
  };
}

function met(row?: MetRow): Candidate | null {
  if (!row?.primaryImageSmall || !row.isPublicDomain) return null;
  return {
    id: `met-${row.objectID}`,
    title: row.title,
    date: row.objectDate ?? "",
    museum: "The Met",
    url: row.objectURL,
    image: row.primaryImageSmall,
    credited: row.artistDisplayName ?? "",
    type: row.classification || row.objectName || "",
    highlight: Boolean(row.isHighlight),
  };
}

function cma(row?: CmaRow): Candidate | null {
  const web = row?.images?.web;
  if (!row || !web?.url || row.share_license_status !== "CC0") return null;
  return {
    id: `cma-${row.id}`,
    title: row.title,
    date: row.creation_date ?? "",
    museum: "Cleveland Museum of Art",
    url: row.url,
    image: web.url,
    credited: row.creators?.[0]?.description?.split(" (")[0] ?? "",
    type: row.type ?? "",
    highlight: Boolean(row.highlight),
  };
}

const fetchers: Record<ArtMuseum, (id: string) => Promise<Candidate | null>> = {
  aic: async (id) =>
    aic(
      (
        await getJson(
          `https://api.artic.edu/api/v1/artworks/${id}?fields=${AIC_FIELDS}`,
          AIC_HEADERS
        )
      )?.data
    ),
  met: async (id) =>
    met(
      await getJson(
        `https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`
      )
    ),
  cma: async (id) =>
    cma(
      (
        await getJson(
          `https://openaccess-api.clevelandart.org/api/artworks/${id}`
        )
      )?.data
    ),
};

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

async function discover(query: string) {
  const aicParams = encodeURIComponent(
    JSON.stringify({
      query: {
        bool: {
          must: [
            { match: { artist_title: { query, operator: "and" } } },
            { term: { is_public_domain: true } },
          ],
        },
      },
    })
  );
  const [aicRows, metIds, cmaRows] = await Promise.all([
    getJson(
      `https://api.artic.edu/api/v1/artworks/search?params=${aicParams}&fields=${AIC_FIELDS}&limit=60`,
      AIC_HEADERS
    ),
    getJson(
      `https://collectionapi.metmuseum.org/public/collection/v1.1/search?q=${encodeURIComponent(query)}&artistOrCulture=true&hasImages=true&isHighlight=true&limit=40`
    ),
    getJson(
      `https://openaccess-api.clevelandart.org/api/artworks/?artists=${encodeURIComponent(query)}&cc0=1&has_image=1&limit=60`
    ),
  ]);
  const metRows = [];
  for (const id of (metIds?.objectIDs ?? []).slice(0, 25))
    metRows.push(await fetchers.met(String(id)));
  const all = [
    ...(aicRows?.data ?? []).map(aic),
    ...metRows,
    ...(cmaRows?.data ?? []).map(cma),
  ].filter(
    (c): c is Candidate => c !== null && fold(c.credited).includes(fold(query))
  );
  all.sort((a, b) => Number(b.highlight) - Number(a.highlight));
  for (const c of all)
    console.log(
      [
        c.id,
        c.highlight ? "*" : " ",
        c.type,
        c.date,
        c.title.slice(0, 80),
      ].join(" | ")
    );
}

async function build() {
  const works: ArtWork[] = [];
  const missing: string[] = [];
  for (const artist of ART_QUIZ_ARTISTS) {
    for (const pick of artist.picks) {
      const [museum, id] = pick.split(":") as [ArtMuseum, string];
      const found = await fetchers[museum](id);
      if (!found) {
        missing.push(`${artist.name} ${pick}`);
        continue;
      }
      const { credited: _c, type: _t, highlight: _h, ...work } = found;
      works.push({ ...work, artist: artist.name });
    }
  }
  if (missing.length) {
    console.error(
      `not public domain, imageless or gone:\n${missing.join("\n")}`
    );
    process.exitCode = 1;
  }
  fs.writeFileSync(ART_QUIZ_JSON, `${JSON.stringify(works, null, 2)}\n`);
  console.log(
    `wrote ${works.length} works by ${ART_QUIZ_ARTISTS.length} artists`
  );
}

const at = process.argv.indexOf("--discover");
void (at > -1 ? discover(process.argv.slice(at + 1).join(" ")) : build());
