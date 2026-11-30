import { z } from "zod";
import {
  CURIUS_HANDLE,
  CURIUS_MAX_PAGES,
  CURIUS_PAGE_SIZE,
  type CuriusRawBookmark,
} from "@/utils/curiusParse";

const bookmarkSchema = z
  .object({
    id: z.union([z.string(), z.number()]),
    createdAt: z.string(),
    note: z.string().nullable().optional(),
    notes: z
      .array(z.object({ text: z.string().nullable().optional() }).passthrough())
      .nullable()
      .optional(),
    highlights: z
      .array(
        z
          .object({
            text: z.string().nullable().optional(),
            comments: z
              .array(
                z
                  .object({ text: z.string().nullable().optional() })
                  .passthrough()
              )
              .nullable()
              .optional(),
          })
          .passthrough()
      )
      .nullable()
      .optional(),
    tags: z
      .array(
        z
          .object({ name: z.string(), slug: z.string().optional() })
          .passthrough()
      )
      .nullable()
      .optional(),
    link: z
      .object({
        url: z.string(),
        title: z.string(),
      })
      .passthrough(),
  })
  .passthrough();

const listByHandleSchema = z.object({
  result: z.object({
    data: z.object({
      bookmarks: z.array(bookmarkSchema),
    }),
  }),
});

async function curiusTrpcQuery<T>(proc: string, input: unknown): Promise<T> {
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

export async function fetchCuriusPage(
  page: number
): Promise<CuriusRawBookmark[]> {
  const body = listByHandleSchema.parse(
    await curiusTrpcQuery("bookmark.listByHandle", {
      handle: CURIUS_HANDLE,
      page,
      limit: CURIUS_PAGE_SIZE,
    })
  );
  return body.result.data.bookmarks;
}

export async function fetchAllCuriusBookmarks(
  onPage?: (page: number, batch: CuriusRawBookmark[]) => void
): Promise<CuriusRawBookmark[]> {
  const records: CuriusRawBookmark[] = [];
  for (let page = 0; page < CURIUS_MAX_PAGES; page++) {
    const batch = await fetchCuriusPage(page);
    if (!batch.length) break;
    records.push(...batch);
    onPage?.(page, batch);
    if (batch.length < CURIUS_PAGE_SIZE) break;
  }
  return records;
}
