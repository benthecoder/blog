import { WIDE_RATIO } from "../../config/artQuiz";
import { chunk, fetchJson, pool } from "./http";

export type CommonsFile = {
  width: number;
  height: number;
  /** A rendition that fits 1280×1280 (or the original when smaller). */
  image: string;
  page: string;
  licence: string;
  publicDomain: boolean;
};

type ImageInfo = {
  width: number;
  height: number;
  url: string;
  thumburl?: string;
  descriptionurl: string;
  extmetadata?: Record<string, { value: string } | undefined>;
};
type QueryResult = {
  query?: {
    normalized?: { from: string; to: string }[];
    pages?: Record<string, { title: string; imageinfo?: ImageInfo[] }>;
  };
};

/** A rendition that fits 1280px, or for a handscroll the largest standard
 * thumbnail that fits its width, so it stays sharp at panning height. */
function sized(info: ImageInfo): string {
  const url = (info.thumburl ?? info.url).split("?")[0] ?? info.url;
  if (!info.thumburl || info.width / info.height <= WIDE_RATIO) return url;
  const width = [3840, 1920].find((w) => w <= info.width);
  return width ? url.replace(/\/\d+px-([^/]+)$/, `/${width}px-$1`) : url;
}

/** Licence and size for each Commons file name, from the imageinfo API. */
export async function fetchCommonsFiles(
  files: readonly string[]
): Promise<Record<string, CommonsFile>> {
  const out: Record<string, CommonsFile> = {};
  for (const batch of chunk(files, 40)) {
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      prop: "imageinfo",
      iiprop: "url|size|extmetadata",
      iiurlwidth: "1280",
      iiurlheight: "1280",
      iiextmetadatafilter: "LicenseShortName|License|Copyrighted",
      titles: batch.map((file) => `File:${file}`).join("|"),
    });
    const res = (await fetchJson(
      `https://commons.wikimedia.org/w/api.php?${params}`
    )) as QueryResult;
    const back = new Map(
      (res.query?.normalized ?? []).map(({ from, to }) => [to, from])
    );
    for (const page of Object.values(res.query?.pages ?? {})) {
      const info = page.imageinfo?.[0];
      if (!info) continue;
      const asked = (back.get(page.title) ?? page.title).replace(/^File:/, "");
      const meta = info.extmetadata ?? {};
      const licence = meta.LicenseShortName?.value ?? meta.License?.value ?? "";
      out[asked] = {
        width: info.width,
        height: info.height,
        image: sized(info),
        page: info.descriptionurl,
        licence,
        publicDomain:
          /cc0/i.test(licence) ||
          (/public domain|^pd/i.test(licence) &&
            meta.Copyrighted?.value !== "True"),
      };
    }
  }
  return out;
}

/** Commons files marked as a digital representation (P6243) of each work,
 * the fallback when a work's own image can't be used. */
export async function fetchRepresentations(
  qids: readonly string[]
): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  await pool(qids, 2, async (qid) => {
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      list: "search",
      srnamespace: "6",
      srlimit: "10",
      srsearch: `haswbstatement:P6243=${qid}`,
    });
    const res = (await fetchJson(
      `https://commons.wikimedia.org/w/api.php?${params}`
    )) as { query?: { search?: { title: string }[] } };
    out[qid] = (res.query?.search ?? []).map((hit) =>
      hit.title.replace(/^File:/, "")
    );
  });
  return out;
}
