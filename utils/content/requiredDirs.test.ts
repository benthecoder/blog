import { expect, it, vi } from "vitest";

vi.mock("@/config/paths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/config/paths")>();
  return {
    ...actual,
    REQUIRED_CONTENT_DIRS: new Set(["/nonexistent/posts"]),
  };
});

import { postFrontmatterSchema } from "./schemas";
import { scanMarkdownDir, scanMarkdownSlugs } from "./markdown";

it("throws when a required content directory is missing", () => {
  expect(() => scanMarkdownSlugs("/nonexistent/posts")).toThrow(
    /Required content directory/
  );
  expect(() =>
    scanMarkdownDir("/nonexistent/posts", postFrontmatterSchema)
  ).toThrow(/Required content directory/);
  expect(scanMarkdownSlugs("/nonexistent/wiki")).toEqual([]);
});
