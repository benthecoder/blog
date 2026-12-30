import type { CuriusSave } from "@/utils/curiusSearch";

// Sample reading list for browser tests, which set CURIUS_FIXTURE=1.
// Off unless asked for, so normal development never shows fake saves,
// and never used in production.
const day = 24 * 60 * 60 * 1000;

function save(
  id: string,
  title: string,
  host: string,
  daysAgo: number,
  passages: string[],
  notes: string[] = []
): CuriusSave {
  return {
    id,
    url: `https://${host}/${id}`,
    title,
    host,
    createdAt: new Date(Date.now() - daysAgo * day).toISOString(),
    tags: [],
    notes,
    highlights: passages,
    comments: [],
    passages: passages.map((text) => ({ text, comments: [] })),
    thoughts: [],
  };
}

export const CURIUS_FIXTURE: CuriusSave[] = [
  save("fx-1", "A short essay on reading slowly", "example.com", 1, [
    "Reading slowly is not reading less; it is letting one sentence finish its work before the next begins.",
    "The margin is where the reader answers back.",
  ]),
  save(
    "fx-2",
    "Notes on keeping a commonplace book",
    "notebook.example",
    2,
    Array.from(
      { length: 18 },
      (_, i) =>
        `Passage ${i + 1}: a commonplace book grows by return visits, and each return adds a line the first reading missed.`
    ),
    ["Worth rereading before starting the new notebook."]
  ),
  save("fx-3", "Why margins matter", "margins.example", 3, [
    "A margin note is a conversation with a past self.",
  ]),
  save("fx-4", "The craft of the footnote", "footnotes.example", 9, [
    "Footnotes are the part of the book where the author thinks aloud.",
    "Some footnotes are essays that missed their book.",
  ]),
  save("fx-5", "On rereading", "reread.example", 10, []),
  save("fx-6", "An older link from last month", "older.example", 24, [
    "Older saves still open beside their link.",
  ]),
];

export function curiusFixtureEnabled() {
  return (
    process.env.NODE_ENV !== "production" && process.env.CURIUS_FIXTURE === "1"
  );
}
