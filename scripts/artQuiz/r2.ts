import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { WIDE_RATIO } from "../../app/quiz/quiz";
import { r2ListImages, r2PutImage } from "../../utils/r2";
import { pool, USER_AGENT } from "./http";

export type MirroredImage = {
  image: string;
  tile: string;
  ratio: number;
};

type CachedMeta = Record<string, { ratio: number; source: string }>;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function downloadImage(
  url: string,
  attempts = 5
): Promise<Buffer | null> {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
    }).catch(() => null);
    if (res?.ok) {
      const type = res.headers.get("content-type") ?? "";
      if (type.startsWith("image/")) {
        const bytes = await res.arrayBuffer().catch(() => null);
        if (bytes && bytes.byteLength > 0) return Buffer.from(bytes);
      }
    }
    if (res?.status === 404 || res?.status === 410) return null;
    const wait = Number(res?.headers.get("retry-after"));
    await sleep(wait > 0 ? wait * 1000 : 1500 * 2 ** (attempt - 1));
  }
  return null;
}

/**
 * Mirrors quiz images into Cloudflare R2 as two WebP renditions:
 *   images/quiz/<slug>/<id>.webp       (play view: max 1280px, or 800px high for wide works)
 *   images/quiz/<slug>/tiles/<id>.webp (summary grid: max 640px, or 420px high for wide works)
 *
 * Idempotent: skips items already present in R2 with a matching cached source URL
 * unless `reupload` is true.
 */
export async function mirrorQuizImages(
  slug: string,
  items: readonly { id: string; sourceUrl: string }[],
  cacheDir: string,
  reupload = false
): Promise<Map<string, MirroredImage>> {
  const prefix = `quiz/${slug}/`;
  const existing = new Set(await r2ListImages(prefix));
  const metaFile = path.join(cacheDir, `r2-${slug}-meta.json`);
  const meta: CachedMeta = fs.existsSync(metaFile)
    ? (JSON.parse(fs.readFileSync(metaFile, "utf8")) as CachedMeta)
    : {};

  const results = new Map<string, MirroredImage>();
  let uploaded = 0;
  let reused = 0;
  let failed = 0;

  await pool(items, 4, async ({ id, sourceUrl }) => {
    const playKey = `${prefix}${id}.webp`;
    const tileKey = `${prefix}tiles/${id}.webp`;
    const cached = meta[id];

    if (
      !reupload &&
      existing.has(playKey) &&
      existing.has(tileKey) &&
      cached &&
      cached.source === sourceUrl
    ) {
      results.set(id, {
        image: `/images/${playKey}`,
        tile: `/images/${tileKey}`,
        ratio: cached.ratio,
      });
      reused++;
      return;
    }

    const raw = await downloadImage(sourceUrl);
    if (!raw) {
      failed++;
      return;
    }

    try {
      // Allow large museum/Commons originals (up to 150M pixels).
      const probe = await sharp(raw, { limitInputPixels: 160_000_000 })
        .rotate()
        .metadata();
      const width = probe.width ?? 0;
      const height = probe.height ?? 0;
      if (!width || !height) {
        failed++;
        return;
      }
      const ratio = Math.round((width / height) * 100) / 100;
      const wide = ratio > WIDE_RATIO;

      const playBuf = await sharp(raw, { limitInputPixels: 160_000_000 })
        .rotate()
        .resize(
          wide
            ? {
                width: 8192,
                height: 800,
                fit: "inside",
                withoutEnlargement: true,
              }
            : {
                width: 1280,
                height: 1280,
                fit: "inside",
                withoutEnlargement: true,
              }
        )
        .webp({ quality: 82 })
        .toBuffer();

      const tileBuf = await sharp(raw, { limitInputPixels: 160_000_000 })
        .rotate()
        .resize(
          wide
            ? {
                width: 2048,
                height: 420,
                fit: "inside",
                withoutEnlargement: true,
              }
            : {
                width: 640,
                height: 640,
                fit: "inside",
                withoutEnlargement: true,
              }
        )
        .webp({ quality: 78 })
        .toBuffer();

      await Promise.all([
        r2PutImage(playKey, playBuf),
        r2PutImage(tileKey, tileBuf),
      ]);

      meta[id] = { ratio, source: sourceUrl };
      results.set(id, {
        image: `/images/${playKey}`,
        tile: `/images/${tileKey}`,
        ratio,
      });
      uploaded++;
      if (uploaded % 50 === 0) {
        fs.mkdirSync(cacheDir, { recursive: true });
        fs.writeFileSync(metaFile, JSON.stringify(meta));
        console.log(
          `  uploaded ${uploaded} (${reused} reused, ${failed} failed)`
        );
      }
    } catch {
      failed++;
    }
  });

  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(metaFile, JSON.stringify(meta));
  console.log(
    `R2 mirror complete: ${uploaded} uploaded, ${reused} reused, ${failed} failed`
  );
  return results;
}
