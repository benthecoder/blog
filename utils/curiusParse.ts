import { createHash } from "node:crypto";
import { linkHost } from "@/utils/tweets/link";
import type { CuriusPassage, CuriusSave } from "@/utils/curiusSearch";

export const CURIUS_HANDLE = "benedict-neo";

type CuriusTag = { name: string; slug: string };

export type CuriusRawBookmark = {
  id: string | number;
  createdAt: string;
  note?: string | null | undefined;
  notes?: { text?: string | null | undefined }[] | null | undefined;
  highlights?:
    | {
        text?: string | null | undefined;
        comments?: { text?: string | null | undefined }[] | null | undefined;
      }[]
    | null
    | undefined;
  tags?: { name: string; slug?: string | undefined }[] | null | undefined;
  link: { url: string; title: string };
};

const TRACKING_PARAM = /^(utm_|fbclid$|gclid$|mc_eid$|ref$)/i;

function cleanMentionMarkup(text: string): string {
  return text
    .replace(/@\[([^\]]+)\]\(\d+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function displayTitle(title: string): string {
  return title
    .replace(/\s*\\+\s*/g, " — ")
    .trim()
    .toLowerCase();
}

// Found by the property tests: a tag named "é" or "🔥" used to slugify to "",
// which breaks tag links. Keep letters in any script, and fall back to a
// short hash when a name has no letters or digits at all.
function slugify(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
  if (slug) return slug;
  return `tag-${createHash("sha256").update(name).digest("hex").slice(0, 8)}`;
}

export function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url.trim());
    parsed.hash = "";
    parsed.hostname = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    const drop: string[] = [];
    parsed.searchParams.forEach((_, key) => {
      if (TRACKING_PARAM.test(key)) drop.push(key);
    });
    for (const key of drop) parsed.searchParams.delete(key);
    parsed.searchParams.sort();
    const path = parsed.pathname.replace(/\/+$/, "");
    const search = parsed.searchParams.toString();
    return `${parsed.protocol}//${parsed.hostname}${path}${search ? `?${search}` : ""}`;
  } catch {
    return url.trim();
  }
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

function collectNotes(bookmark: CuriusRawBookmark): string[] {
  const out: string[] = [];
  if (bookmark.note?.trim()) out.push(cleanMentionMarkup(bookmark.note));
  for (const note of bookmark.notes ?? []) {
    const text = cleanMentionMarkup(note.text ?? "");
    if (text) out.push(text);
  }
  return unique(out);
}

function collectPassages(bookmark: CuriusRawBookmark): CuriusPassage[] {
  const passages: CuriusPassage[] = [];
  for (const highlight of bookmark.highlights ?? []) {
    const text = cleanMentionMarkup(highlight.text ?? "");
    const comments = unique(
      (highlight.comments ?? []).map((comment) =>
        cleanMentionMarkup(comment.text ?? "")
      )
    );
    if (!text && !comments.length) continue;
    passages.push({ text, comments });
  }
  return passages;
}

function bookmarkTags(bookmark: CuriusRawBookmark): CuriusTag[] {
  return (bookmark.tags ?? [])
    .filter((tag) => tag.name.trim())
    .map((tag) => ({
      name: tag.name,
      slug: tag.slug || slugify(tag.name),
    }));
}

export function toRecord(bookmark: CuriusRawBookmark): CuriusSave {
  const passages = collectPassages(bookmark);
  const highlights = passages.map((passage) => passage.text).filter(Boolean);
  const comments = unique(passages.flatMap((passage) => passage.comments));
  const notes = collectNotes(bookmark);
  const tags = bookmarkTags(bookmark);
  return {
    id: String(bookmark.id),
    title: displayTitle(bookmark.link.title),
    url: bookmark.link.url,
    host: linkHost(bookmark.link.url),
    createdAt: bookmark.createdAt,
    tags,
    notes,
    highlights,
    comments,
    passages,
    thoughts: [],
  };
}

export function searchTextOf(save: CuriusSave): string {
  return [
    save.title,
    save.host,
    save.url,
    ...save.tags.map((tag) => `${tag.name} ${tag.slug}`),
    ...save.notes,
    ...save.highlights,
    ...save.comments,
  ]
    .join("\n")
    .trim();
}

export function contentHashOf(save: CuriusSave): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        url: save.url,
        title: save.title,
        tags: save.tags,
        notes: save.notes,
        passages: save.passages,
      })
    )
    .digest("hex");
}

export function countParts(save: CuriusSave) {
  return {
    highlights: save.highlights.length,
    comments: save.comments.length,
    notes: save.notes.length,
  };
}
