import { highlightExcerpt } from "@/utils/digest/highlightExcerpt";
import { normalizeUrl } from "@/utils/curiusParse";

export type SundaySave = {
  url: string;
  title: string;
  createdAt: string;
  highlights: string[];
  notes: string[];
  comments: string[];
};

export type SundayThought = {
  content: string;
  link: string;
  linkTitle?: string | null;
  createdAt: string;
};

export type SundayItem = {
  url: string;
  title: string;
  excerpts: string[];
  takes: string[];
};

function uniqueTexts(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const text = value.replace(/\s+/g, " ").trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

function excerptsOf(highlights: string[]): string[] {
  return uniqueTexts(highlights.map(highlightExcerpt));
}

/** Assemble a Sunday links draft from his saves and URL-linked thoughts only. */
export function assembleSundayItems(
  saves: SundaySave[],
  thoughts: SundayThought[]
): SundayItem[] {
  const byUrl = new Map<string, SundayThought[]>();
  for (const thought of thoughts) {
    const key = normalizeUrl(thought.link);
    if (!key) continue;
    const list = byUrl.get(key);
    if (list) list.push(thought);
    else byUrl.set(key, [thought]);
  }

  const used = new Set<string>();
  const items: SundayItem[] = [];
  const chronological = [...saves].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  for (const save of chronological) {
    const key = normalizeUrl(save.url);
    if (key) used.add(key);
    const linked = key ? (byUrl.get(key) ?? []) : [];
    items.push({
      url: save.url,
      title: save.title,
      excerpts: excerptsOf(save.highlights),
      takes: uniqueTexts([
        ...linked.map((thought) => thought.content),
        ...save.notes,
        ...save.comments,
      ]),
    });
  }

  const leftover = thoughts
    .filter((thought) => {
      const key = normalizeUrl(thought.link);
      return Boolean(key) && !used.has(key);
    })
    .sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );

  for (const thought of leftover) {
    const key = normalizeUrl(thought.link);
    if (!key || used.has(key)) continue;
    used.add(key);
    items.push({
      url: thought.link,
      title: thought.linkTitle?.trim() || thought.link,
      excerpts: [],
      takes: uniqueTexts([thought.content]),
    });
  }

  return items;
}

/** Markdown in the shape of his published sunday links posts. */
export function sundayDraftMarkdown(items: SundayItem[]): string {
  if (!items.length) return "";
  return (
    items
      .map((item) => {
        const lines = [`- [${item.title}](${item.url})`];
        if (item.excerpts.length) {
          lines.push(
            item.excerpts.map((excerpt) => `  > ${excerpt}`).join("\n  >\n")
          );
        }
        for (const take of item.takes) {
          lines.push(`  - ${take.replace(/\n/g, "\n    ")}`);
        }
        return lines.join("\n");
      })
      .join("\n\n") + "\n"
  );
}
