import { afterEach, expect, it, vi } from "vitest";
import { fetchAllCuriusBookmarks } from "./curiusFetch";
import { CURIUS_PAGES_MAX, CURIUS_PAGE_SIZE } from "./curiusInvariants";

function page(size: number, offset: number) {
  return {
    result: {
      data: {
        bookmarks: Array.from({ length: size }, (_, i) => ({
          id: offset + i,
          createdAt: "2026-01-01T00:00:00.000Z",
          link: { url: `https://example.com/${offset + i}`, title: "t" },
        })),
      },
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

it("stops at the first short page", async () => {
  const fetchMock = vi.fn(async (url: string) => {
    const input = JSON.parse(decodeURIComponent(url.split("input=")[1]!));
    const size = input.page < 2 ? CURIUS_PAGE_SIZE : 7;
    return Response.json(page(size, input.page * CURIUS_PAGE_SIZE));
  });
  vi.stubGlobal("fetch", fetchMock);
  const all = await fetchAllCuriusBookmarks();
  expect(all).toHaveLength(2 * CURIUS_PAGE_SIZE + 7);
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

it("throws instead of returning a truncated list at the page cap", async () => {
  const fetchMock = vi.fn(async () => Response.json(page(CURIUS_PAGE_SIZE, 0)));
  vi.stubGlobal("fetch", fetchMock);
  await expect(fetchAllCuriusBookmarks()).rejects.toThrow(
    /raise CURIUS_PAGES_MAX/
  );
  expect(fetchMock).toHaveBeenCalledTimes(CURIUS_PAGES_MAX);
});

it("fails loudly on an upstream error", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("no", { status: 503 }))
  );
  await expect(fetchAllCuriusBookmarks()).rejects.toThrow(/503/);
});
