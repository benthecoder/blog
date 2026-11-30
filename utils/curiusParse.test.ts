import { expect, it } from "vitest";
import {
  contentHashOf,
  normalizeUrl,
  toRecord,
  type CuriusRawBookmark,
} from "./curiusParse";

it("normalizes hosts, slashes, and tracking params, and keeps real query", () => {
  expect(
    normalizeUrl(
      "https://WWW.Example.com/path/?utm_source=x&q=rust&fbclid=1#top"
    )
  ).toBe("https://example.com/path?q=rust");
  expect(normalizeUrl("https://example.com/path/")).toBe(
    "https://example.com/path"
  );
  expect(normalizeUrl("https://example.com")).toBe("https://example.com");
});

it("turns a raw bookmark into passages, notes, and a stable hash", () => {
  const raw: CuriusRawBookmark = {
    id: 42,
    createdAt: "2026-01-02T00:00:00.000Z",
    note: "i miss taiwan",
    notes: [],
    highlights: [
      {
        text: "Verification is the new bottleneck",
        comments: [{ text: "follow the evidence" }],
      },
    ],
    tags: [{ name: "SWE papers" }],
    link: {
      url: "https://www.anthropic.com/research/migrating-api-to-rust",
      title: "Migrating our Messages API to Rust \\ Anthropic",
    },
  };
  const save = toRecord(raw);
  expect(save.id).toBe("42");
  expect(save.title).toBe("migrating our messages api to rust — anthropic");
  expect(save.host).toBe("anthropic.com");
  expect(save.notes).toEqual(["i miss taiwan"]);
  expect(save.highlights).toEqual(["Verification is the new bottleneck"]);
  expect(save.comments).toEqual(["follow the evidence"]);
  expect(save.passages[0]).toEqual({
    text: "Verification is the new bottleneck",
    comments: ["follow the evidence"],
  });
  expect(save.tags[0]?.slug).toBe("swe-papers");
  expect(contentHashOf(save)).toBe(contentHashOf(toRecord(raw)));
  expect(contentHashOf(save)).not.toBe(
    contentHashOf(toRecord({ ...raw, note: "changed" }))
  );
});
