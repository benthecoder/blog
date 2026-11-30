import { afterEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/curius/route";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("logs why curius failed while answering 502 uncached", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ links: [{ id: 1 }] }))
  );
  const response = await GET();
  expect(response.status).toBe(502);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(error).toHaveBeenCalledWith(
    "curius bookmarks failed:",
    expect.any(Error)
  );
});
