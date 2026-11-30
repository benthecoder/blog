import { unstable_cache } from "next/cache";
import { z } from "zod";
import { linkHost } from "@/utils/tweets/link";
import {
  popularTags,
  searchCuriusRecords,
  type CuriusRecord,
  type CuriusSearchResult,
} from "@/utils/curiusSearch";

const CURIUS_HANDLE = "benedict-neo";
const PAGE_SIZE = 100;
const MAX_PAGES = 40;
export const CURIUS_LIBRARY_REVALIDATE_SECONDS = 3600;

const commentSchema = z.object({
  text: z.string().nullable().optional(),
  userId: z.union([z.string(), z.number()]).nullable().optional(),
});

const highlightSchema = z.object({
  text: z.string().nullable().optional(),
  comments: z.array(commentSchema).nullable().optional(),
});

const noteSchema = z.object({
  text: z.string().nullable().optional(),
  userId: z.union([z.string(), z.number()]).nullable().optional(),
});

const tagSchema = z.object({
  name: z.string(),
  slug: z.string().optional(),
});

const bookmarkSchema = z.object({
  id: z.union([z.string(), z.number()]),
  createdAt: z.string(),
  note: z.string().nullable().optional(),
  notes: z.array(noteSchema).nullable().optional(),
  highlights: z.array(highlightSchema).nullable().optional(),
  tags: z.array(tagSchema).nullable().optional(),
  link: z.object({
    url: z.string(),
    title: z.string(),
  }),
});

const listByHandleSchema = z.object({
  result: z.object({
    data: z.object({
      bookmarks: z.array(bookmarkSchema),
    }),
  }),
});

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

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function trpcQuery<T>(proc: string, input: unknown): Promise<T> {
  const url = `https://curius.app/trpc/${proc}?input=${encodeURIComponent(JSON.stringify(input))}`;
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`curius ${proc} ${res.status}`);
  }
  return (await res.json()) as T;
}

function collectNotes(bookmark: z.infer<typeof bookmarkSchema>): string[] {
  const out: string[] = [];
  if (bookmark.note?.trim()) out.push(cleanMentionMarkup(bookmark.note));
  for (const note of bookmark.notes ?? []) {
    const text = cleanMentionMarkup(note.text ?? "");
    if (text) out.push(text);
  }
  return [...new Set(out)];
}

function toRecord(bookmark: z.infer<typeof bookmarkSchema>): CuriusRecord {
  const highlights: string[] = [];
  const comments: string[] = [];
  for (const highlight of bookmark.highlights ?? []) {
    const text = cleanMentionMarkup(highlight.text ?? "");
    if (text) highlights.push(text);
    for (const comment of highlight.comments ?? []) {
      const body = cleanMentionMarkup(comment.text ?? "");
      if (body) comments.push(body);
    }
  }
  const tags = (bookmark.tags ?? []).map((tag) => ({
    name: tag.name,
    slug: tag.slug || slugify(tag.name),
  }));
  return {
    id: String(bookmark.id),
    title: displayTitle(bookmark.link.title),
    url: bookmark.link.url,
    host: linkHost(bookmark.link.url),
    createdAt: bookmark.createdAt,
    tags,
    notes: collectNotes(bookmark),
    highlights,
    comments,
  };
}

async function fetchLibrary(): Promise<CuriusRecord[]> {
  const records: CuriusRecord[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = listByHandleSchema.parse(
      await trpcQuery("bookmark.listByHandle", {
        handle: CURIUS_HANDLE,
        page,
        limit: PAGE_SIZE,
      })
    );
    const batch = body.result.data.bookmarks;
    if (!batch.length) break;
    for (const bookmark of batch) records.push(toRecord(bookmark));
    if (batch.length < PAGE_SIZE) break;
  }
  return records;
}

const loadCuriusLibrary = unstable_cache(fetchLibrary, ["curius-library-v1"], {
  revalidate: CURIUS_LIBRARY_REVALIDATE_SECONDS,
});

export async function searchCuriusLibrary(
  query: string,
  tag = "",
  limit = 30
): Promise<CuriusSearchResult> {
  const records = await loadCuriusLibrary();
  return {
    hits: searchCuriusRecords(records, query, tag, limit),
    tags: popularTags(records),
  };
}
