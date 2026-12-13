import { chunk, fetchJson, pool } from "./http";

const MET = "https://collectionapi.metmuseum.org/public/collection";
const AIC = "https://api.artic.edu/api/v1/artworks";
const CMA = "https://openaccess-api.clevelandart.org/api/artworks";
const AIC_HEADERS = {
  "AIC-User-Agent": "bneo.xyz art quiz (https://bneo.xyz)",
};

export type Highlights = { met: string[]; aic: string[]; cma: string[] };

/** Each museum's own "highlights": Met isHighlight, AIC is_boosted, CMA highlight. */
export async function fetchHighlights(): Promise<Highlights> {
  const met: string[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = (await fetchJson(
      `${MET}/v1.1/search?q=*&isHighlight=true&limit=500&offset=${offset}`
    )) as { objectIDs?: number[] | null } | null;
    const ids = page?.objectIDs ?? [];
    met.push(...ids.map(String));
    if (ids.length < 500) break;
  }
  const aic: string[] = [];
  for (let page = 1; ; page++) {
    const res = (await fetchJson(
      `${AIC}/search?query[term][is_boosted]=true&fields=id&limit=100&page=${page}`,
      { headers: AIC_HEADERS }
    )) as { data: { id: number }[] };
    aic.push(...res.data.map((row) => String(row.id)));
    if (res.data.length < 100) break;
  }
  const cmaRes = (await fetchJson(`${CMA}/?highlight=1&limit=1000`)) as {
    data: { accession_number: string }[];
  };
  const cma = cmaRes.data.map((row) => row.accession_number);
  return { met, aic, cma };
}

export type MuseumImage = {
  source: "met" | "aic" | "cma";
  image: string;
  sourceUrl: string;
};

type MetObject = {
  isPublicDomain?: boolean;
  primaryImageSmall?: string;
  objectURL?: string;
};
type AicRow = {
  id: number;
  image_id?: string | null;
  is_public_domain?: boolean;
};
type CmaRow = {
  url?: string;
  share_license_status?: string;
  images?: { web?: { url?: string } | null } | null;
};

/** The museum's own CC0 image for each work that has one, keyed by museum id. */
export async function fetchMuseumImages(ids: {
  met: string[];
  aic: string[];
  cma: string[];
}): Promise<Record<string, MuseumImage>> {
  const out: Record<string, MuseumImage> = {};
  await pool(ids.met, 6, async (id) => {
    const row = (await fetchJson(
      `${MET}/v1/objects/${id}`
    )) as MetObject | null;
    if (row?.isPublicDomain && row.primaryImageSmall)
      out[`met:${id}`] = {
        source: "met",
        image: row.primaryImageSmall,
        sourceUrl:
          row.objectURL ??
          `https://www.metmuseum.org/art/collection/search/${id}`,
      };
  });
  for (const batch of chunk(ids.aic, 100)) {
    const res = (await fetchJson(
      `${AIC}?ids=${batch.join(",")}&fields=id,image_id,is_public_domain&limit=100`,
      { headers: AIC_HEADERS }
    )) as { data: AicRow[] };
    for (const row of res.data)
      if (row.is_public_domain && row.image_id)
        out[`aic:${row.id}`] = {
          source: "aic",
          image: `https://www.artic.edu/iiif/2/${row.image_id}/full/1686,/0/default.jpg`,
          sourceUrl: `https://www.artic.edu/artworks/${row.id}`,
        };
  }
  await pool(ids.cma, 6, async (accession) => {
    const res = (await fetchJson(
      `${CMA}/${encodeURIComponent(accession)}`
    )) as { data?: CmaRow } | null;
    const row = res?.data;
    const url = row?.images?.web?.url;
    if (row?.share_license_status === "CC0" && url)
      out[`cma:${accession}`] = {
        source: "cma",
        image: url,
        sourceUrl: row.url ?? "https://www.clevelandart.org",
      };
  });
  return out;
}
