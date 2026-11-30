import { z } from "zod";
import { CURIUS_HANDLE, type CuriusRawBookmark } from "@/utils/curiusParse";
import {
  CURIUS_PAGES_MAX,
  CURIUS_PAGE_SIZE,
  CURIUS_PAGE_TIMEOUT_MS,
  CuriusSyncError,
} from "@/utils/curiusInvariants";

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

async function curiusTrpcQuery(
  proc: string,
  input: unknown,
  deadline: AbortSignal | undefined
): Promise<unknown> {
  const url = `https://curius.app/trpc/${proc}?input=${encodeURIComponent(JSON.stringify(input))}`;
  const pageTimeout = AbortSignal.timeout(CURIUS_PAGE_TIMEOUT_MS);
  const res = await fetch(url, {
    cache: "no-store",
    signal: deadline ? AbortSignal.any([deadline, pageTimeout]) : pageTimeout,
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`curius ${proc} ${res.status}`);
  }
  return res.json();
}

export async function fetchCuriusPage(
  page: number,
  deadline?: AbortSignal
): Promise<CuriusRawBookmark[]> {
  const body = listByHandleSchema.parse(
    await curiusTrpcQuery(
      "bookmark.listByHandle",
      { handle: CURIUS_HANDLE, page, limit: CURIUS_PAGE_SIZE },
      deadline
    )
  );
  const bookmarks = body.result.data.bookmarks;
  if (bookmarks.length > CURIUS_PAGE_SIZE) {
    throw new CuriusSyncError(
      `curius page ${page} returned ${bookmarks.length} saves (page size ${CURIUS_PAGE_SIZE})`
    );
  }
  return bookmarks;
}

/**
 * Every save, newest first. Reaching CURIUS_PAGES_MAX without a short page
 * throws: a silently truncated list would make the full sync soft-delete the
 * oldest saves.
 */
export async function fetchAllCuriusBookmarks(
  deadline?: AbortSignal
): Promise<CuriusRawBookmark[]> {
  const records: CuriusRawBookmark[] = [];
  for (let page = 0; page < CURIUS_PAGES_MAX; page++) {
    const batch = await fetchCuriusPage(page, deadline);
    records.push(...batch);
    if (batch.length < CURIUS_PAGE_SIZE) return records;
  }
  throw new CuriusSyncError(
    `curius has more than ${CURIUS_PAGES_MAX * CURIUS_PAGE_SIZE} saves; raise CURIUS_PAGES_MAX`
  );
}
