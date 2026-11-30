import { normalizeUrl } from "@/utils/curiusParse";
import { markdownLinks } from "@/utils/thoughtMarkdown";
import { parsePublicUrl } from "@/utils/tweets/link";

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
};

/** A stored link, or the first public URL in the thought itself. */
function thoughtLinkUrl(thought: SundayThought): string | null {
  const fromField = thought.link?.trim();
  if (fromField) return parsePublicUrl(fromField) ?? fromField;
  return markdownLinks(thought.content)[0]?.href ?? null;
}

/** Assemble a Sunday links draft from tweet posts that have a link. */
export function assembleSundayDraft(
  thoughts: SundayThought[]
): SundayDraftBody {
  const chronological = [...thoughts].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
  const links: SundayLinkItem[] = [];
  const byUrl = new Map<string, SundayLinkItem>();

  for (const thought of chronological) {
    const url = thoughtLinkUrl(thought);
    if (!url) continue;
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

  return { links };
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
  const body = parts.join("\n\n");
  return body ? body + "\n" : "";
}
