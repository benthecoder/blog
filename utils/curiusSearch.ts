export type CuriusRecord = {
  id: string;
  title: string;
  url: string;
  host: string;
  createdAt: string;
  tags: { name: string; slug: string }[];
  notes: string[];
  highlights: string[];
  comments: string[];
};

export type CuriusPassage = {
  text: string;
  comments: string[];
};

type CuriusThoughtLink = {
  id: number;
  content: string;
};

export type CuriusSave = CuriusRecord & {
  passages: CuriusPassage[];
  thoughts: CuriusThoughtLink[];
};

type CuriusSnippetKind = "highlight" | "note" | "comment";

export type CuriusHit = {
  id: string;
  title: string;
  url: string;
  host: string;
  createdAt: string;
  tags: { name: string; slug: string }[];
  snippet: string | null;
  snippetKind: CuriusSnippetKind | null;
};

export type CuriusSearchResult = {
  hits: CuriusHit[];
  tags: { name: string; slug: string }[];
};

export function tokenize(query: string): string[] {
  return query
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .map((token) => token.trim())
    .filter((token) => token.length > 0);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Match a token at a word start, so "anthro" hits "anthropic"
 *  but "rust" does not hit "Braintrust" or "trusted". */
export function hasWord(text: string, token: string): boolean {
  if (!token) return false;
  const hay = text.toLowerCase();
  const needle = token.toLowerCase();
  if (!/^[\p{L}\p{N}]+$/u.test(needle)) {
    return hay.includes(needle);
  }
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegex(needle)}`, "iu");
  return pattern.test(hay);
}

function allWords(text: string, tokens: string[]): boolean {
  return tokens.every((token) => hasWord(text, token));
}

function phraseIn(text: string, phrase: string): boolean {
  const hay = text.toLowerCase();
  const needle = phrase.toLowerCase().trim();
  if (!needle) return false;
  if (needle.includes(" ")) return hay.includes(needle);
  return hasWord(text, needle);
}

function pickSnippet(
  record: CuriusRecord,
  tokens: string[],
  phrase: string
): { snippet: string; kind: CuriusSnippetKind } | null {
  const fields: { kind: CuriusSnippetKind; values: string[] }[] = [
    { kind: "comment", values: record.comments },
    { kind: "note", values: record.notes },
    { kind: "highlight", values: record.highlights },
  ];
  for (const field of fields) {
    for (const value of field.values) {
      if (phraseIn(value, phrase) || allWords(value, tokens)) {
        return { snippet: value, kind: field.kind };
      }
    }
  }
  return null;
}

function tagMatches(record: CuriusRecord, tag: string): boolean {
  const want = tag.trim().toLowerCase();
  if (!want) return true;
  return record.tags.some(
    (item) => item.slug === want || item.name.toLowerCase() === want
  );
}

export function shortAge(createdAt: string, now = Date.now()): string {
  const then = new Date(createdAt).getTime();
  if (!Number.isFinite(then)) return "";
  const minutes = Math.max(0, Math.floor((now - then) / 60_000));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 40) return `${days}d`;
  return new Date(createdAt)
    .toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "America/Chicago",
    })
    .toLowerCase()
    .replace(/,/g, "");
}

function toHit(
  record: CuriusRecord,
  snippet: { snippet: string; kind: CuriusSnippetKind } | null
): CuriusHit {
  return {
    id: record.id,
    title: record.title,
    url: record.url,
    host: record.host,
    createdAt: record.createdAt,
    tags: record.tags,
    snippet: snippet?.snippet ?? null,
    snippetKind: snippet?.kind ?? null,
  };
}

export function popularTags(
  records: CuriusRecord[],
  limit = 10
): { name: string; slug: string }[] {
  const counts = new Map<string, { name: string; slug: string; n: number }>();
  for (const record of records) {
    for (const tag of record.tags) {
      const current = counts.get(tag.slug);
      if (current) current.n += 1;
      else counts.set(tag.slug, { name: tag.name, slug: tag.slug, n: 1 });
    }
  }
  return [...counts.values()]
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map(({ name, slug }) => ({ name, slug }));
}

export function searchCuriusRecords(
  records: CuriusRecord[],
  query: string,
  tag = "",
  limit = 30
): CuriusHit[] {
  const filtered = tag
    ? records.filter((record) => tagMatches(record, tag))
    : records;
  const phrase = query.trim().toLowerCase();
  const tokens = tokenize(query);
  if (!phrase && !tokens.length) {
    return filtered.slice(0, limit).map((record) => toHit(record, null));
  }

  const scored: { hit: CuriusHit; score: number; createdAt: number }[] = [];
  for (const record of filtered) {
    const title = record.title;
    const host = record.host;
    const tagText = record.tags
      .map((item) => `${item.name} ${item.slug}`)
      .join(" ");
    let score = 0;
    if (phraseIn(title, phrase)) score += 40;
    if (allWords(title, tokens)) score += 30;
    else score += tokens.filter((token) => hasWord(title, token)).length * 8;
    if (allWords(host, tokens) || phraseIn(host, phrase)) score += 24;
    if (allWords(tagText, tokens) || phraseIn(tagText, phrase)) score += 20;
    const snippet = pickSnippet(record, tokens, phrase);
    if (snippet) {
      score += phraseIn(snippet.snippet, phrase) ? 16 : 12;
      if (snippet.kind === "note" || snippet.kind === "comment") score += 2;
    }
    if (score <= 0) continue;
    const createdAt = new Date(record.createdAt).getTime() || 0;
    if (Date.now() - createdAt < 1000 * 60 * 60 * 24 * 30) score += 1;
    scored.push({
      hit: toHit(record, snippet),
      score,
      createdAt,
    });
  }
  scored.sort((a, b) => b.score - a.score || b.createdAt - a.createdAt);
  return scored.slice(0, limit).map((item) => item.hit);
}
