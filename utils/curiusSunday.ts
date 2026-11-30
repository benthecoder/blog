import { normalizeUrl } from "@/utils/curiusParse";

export type SundayThought = {
  content: string;
  link?: string | null;
  linkTitle?: string | null;
  createdAt: string;
};

type SundayLinkItem = {
  url: string;
  title: string;
  thoughts: string[];
};

export type SundayDraftBody = {
  links: SundayLinkItem[];
  notes: string[];
};

function hasLink(
  thought: SundayThought
): thought is SundayThought & { link: string } {
  return Boolean(thought.link && thought.link.trim());
}

/** Assemble a Sunday links draft from his tweet posts only. */
export function assembleSundayDraft(
  thoughts: SundayThought[]
): SundayDraftBody {
  const chronological = [...thoughts].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
  const links: SundayLinkItem[] = [];
  const byUrl = new Map<string, SundayLinkItem>();
  const notes: string[] = [];

  for (const thought of chronological) {
    if (!hasLink(thought)) {
      notes.push(thought.content);
      continue;
    }
    const url = thought.link.trim();
    const key = normalizeUrl(url);
    const existing = key ? byUrl.get(key) : undefined;
    if (existing) {
      existing.thoughts.push(thought.content);
      continue;
    }
    const item: SundayLinkItem = {
      url,
      title: thought.linkTitle?.trim() || url,
      thoughts: [thought.content],
    };
    if (key) byUrl.set(key, item);
    links.push(item);
  }

  return { links, notes };
}

/** Markdown in the shape of his published sunday links posts, thoughts only. */
export function sundayDraftMarkdown(draft: SundayDraftBody): string {
  const parts: string[] = [];
  for (const item of draft.links) {
    const lines = [`- [${item.title}](${item.url})`];
    for (const thought of item.thoughts) {
      lines.push(`  ${thought.replace(/\n/g, "\n  ")}`);
    }
    parts.push(lines.join("\n"));
  }
  const notes = draft.notes.join("\n\n");
  const body = [...parts, notes].filter(Boolean).join("\n\n");
  return body ? body + "\n" : "";
}
