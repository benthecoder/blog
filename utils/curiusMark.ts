import { tokenize } from "@/utils/curiusSearch";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export type MarkSpan = { text: string; match: boolean };

/** Split text into spans, marking word-start prefixes of the query tokens. */
export function markSpans(text: string, query: string): MarkSpan[] {
  const tokens = tokenize(query).filter((token) => token.length > 0);
  if (!tokens.length || !text) return text ? [{ text, match: false }] : [];
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${tokens.map((token) => `${escapeRegex(token)}[\\p{L}\\p{N}]*`).join("|")})`,
    "giu"
  );
  const spans: MarkSpan[] = [];
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    const value = match[0] ?? "";
    if (!value) continue;
    if (start > cursor)
      spans.push({ text: text.slice(cursor, start), match: false });
    spans.push({ text: value, match: true });
    cursor = start + value.length;
  }
  if (cursor < text.length)
    spans.push({ text: text.slice(cursor), match: false });
  return spans.length ? spans : [{ text, match: false }];
}
