import { expect, it } from "vitest";
import {
  hasWord,
  matchCuriusRecordByUrl,
  searchCuriusRecords,
  tokenize,
  type CuriusRecord,
} from "./curiusSearch";

function record(
  partial: Partial<CuriusRecord> & Pick<CuriusRecord, "id" | "title" | "url">
): CuriusRecord {
  return {
    host: "example.com",
    createdAt: "2026-01-01T00:00:00.000Z",
    tags: [],
    notes: [],
    highlights: [],
    comments: [],
    ...partial,
  };
}

const library: CuriusRecord[] = [
  record({
    id: "anthropic-rust",
    title: "migrating our messages api to rust — anthropic",
    url: "https://www.anthropic.com/research/migrating-api-to-rust",
    host: "anthropic.com",
    createdAt: "2026-11-26T00:00:00.000Z",
    highlights: ["rewrite only the parts that are slowing the system down"],
  }),
  record({
    id: "braintrust",
    title: "braintrust data",
    url: "https://www.braintrustdata.com",
    host: "braintrustdata.com",
    createdAt: "2026-02-01T00:00:00.000Z",
    highlights: [
      "Braintrust is the enterprise-grade stack for building AI products",
    ],
  }),
  record({
    id: "trust",
    title: "ai and trust",
    url: "https://example.com/trust",
    host: "example.com",
    highlights: ["I trusted my phone to wake me on time"],
  }),
  record({
    id: "writers",
    title: "when writers drink",
    url: "https://maisonneuve.org/article/when-writers-drink",
    host: "maisonneuve.org",
    highlights: [
      "he would wake at 5 am, write until 10 am and then immediately begin drinking",
      "bullfights were sedatives compared to weekends with Fitzgerald",
    ],
  }),
  record({
    id: "tacit",
    title: "tacit knowledge",
    url: "https://en.wikipedia.org/wiki/Tacit_knowledge",
    host: "en.wikipedia.org",
    highlights: ["we can know more than we can tell"],
  }),
  record({
    id: "bloom",
    title: "bloom filters",
    url: "https://samwho.dev/bloom-filters",
    host: "samwho.dev",
    tags: [{ name: "swe papers", slug: "swe-papers" }],
  }),
  record({
    id: "taiwan",
    title: "visiting taiwan w/ jensen huang | lex fridman - youtube",
    url: "https://www.youtube.com/watch?v=FGCP2F_7rQk",
    host: "youtube.com",
    notes: ["i miss taiwan"],
  }),
];

it("does not treat rust as a substring of braintrust or trusted", () => {
  expect(hasWord("braintrust data", "rust")).toBe(false);
  expect(hasWord("I trusted my phone", "rust")).toBe(false);
  expect(hasWord("migrating our messages api to rust", "rust")).toBe(true);
  expect(
    hasWord("migrating our messages api to rust — anthropic", "anthro")
  ).toBe(true);
});

it("lets a prefix find the anthropic rust post", () => {
  expect(searchCuriusRecords(library, "anthro")[0]?.id).toBe("anthropic-rust");
});

it("ranks the rust post first for the query rust", () => {
  const hits = searchCuriusRecords(library, "rust");
  expect(hits[0]?.id).toBe("anthropic-rust");
  expect(hits.some((hit) => hit.id === "braintrust")).toBe(false);
  expect(hits.some((hit) => hit.id === "trust")).toBe(false);
});

it("finds a page by a highlight, a title, and a note", () => {
  expect(searchCuriusRecords(library, "fitzgerald")[0]?.id).toBe("writers");
  expect(searchCuriusRecords(library, "writers drink")[0]?.id).toBe("writers");
  expect(searchCuriusRecords(library, "tacit knowledge")[0]?.id).toBe("tacit");
  expect(searchCuriusRecords(library, "bloom filter")[0]?.id).toBe("bloom");
  const taiwan = searchCuriusRecords(library, "taiwan")[0];
  expect(taiwan?.id).toBe("taiwan");
  expect(taiwan?.snippet).toBe("i miss taiwan");
  expect(taiwan?.snippetKind).toBe("note");
});

it("filters by tag slug", () => {
  const hits = searchCuriusRecords(library, "", "swe-papers");
  expect(hits.map((hit) => hit.id)).toEqual(["bloom"]);
});

it("returns recent items when the query is empty", () => {
  const hits = searchCuriusRecords(library, "", "", 3);
  expect(hits).toHaveLength(3);
  expect(hits[0]?.snippet).toBeNull();
});

it("tokenizes mixed punctuation without dropping words", () => {
  expect(tokenize("writers drink")).toEqual(["writers", "drink"]);
  expect(tokenize("  Tacit   knowledge ")).toEqual(["tacit", "knowledge"]);
});

it("matches a pasted url even when www or a trailing slash is different", () => {
  const hit = matchCuriusRecordByUrl(
    library,
    "https://anthropic.com/research/migrating-api-to-rust/"
  );
  expect(hit?.id).toBe("anthropic-rust");
  expect(hit?.title).toMatch(/migrating our messages api to rust/i);
  expect(
    matchCuriusRecordByUrl(library, "https://example.com/not-saved")
  ).toBeNull();
});
