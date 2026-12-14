import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import { WIKI_DIR, isSafeSlug } from "@/config/paths";
import { readMarkdownFile, scanMarkdownDir } from "@/utils/content/markdown";
import { wikiFrontmatterSchema } from "@/utils/content/schemas";
import { parseTags } from "@/utils/content/tags";
import { extractWikiCards, type WikiCard } from "./cards";

export interface WikiEntry {
  slug: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  lastUpdated: string;
  cardCount: number;
}

export interface WikiPageData extends WikiEntry {
  content: string;
  bodyWithoutCards: string;
  cards: WikiCard[];
}

export interface WikiCategoryGroup {
  category: string;
  entries: WikiEntry[];
}

export function categoryBreadcrumbs(category: string): string[] {
  return category
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean);
}

export function listWikiEntries(dir: string = WIKI_DIR): WikiEntry[] {
  return scanMarkdownDir(dir, wikiFrontmatterSchema)
    .map(({ slug, data, content }) => {
      const title = data.title?.trim() || slug;
      const { cards } = extractWikiCards(content, slug, title);
      return {
        slug,
        title,
        description: data.description?.trim() ?? "",
        category: data.category?.trim() || "uncategorized",
        tags: parseTags(data.tags).filter(Boolean),
        lastUpdated: data.lastUpdated?.trim() ?? "",
        cardCount: cards.length,
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

export const getWikiEntries = cache(function getWikiEntries(): WikiEntry[] {
  return listWikiEntries(WIKI_DIR);
});

export function loadWikiPage(
  slug: string,
  dir: string = WIKI_DIR
): WikiPageData | null {
  if (!isSafeSlug(slug)) return null;
  const filePath = path.join(dir, `${slug}.md`);
  if (!fs.existsSync(filePath)) return null;
  const { data, content } = readMarkdownFile(filePath, wikiFrontmatterSchema);
  const title = data.title?.trim() || slug;
  const { cards, bodyWithoutCards } = extractWikiCards(content, slug, title);
  return {
    slug,
    title,
    description: data.description?.trim() ?? "",
    category: data.category?.trim() || "uncategorized",
    tags: parseTags(data.tags).filter(Boolean),
    lastUpdated: data.lastUpdated?.trim() ?? "",
    cardCount: cards.length,
    content,
    bodyWithoutCards,
    cards,
  };
}

export function getAllWikiCards(dir: string = WIKI_DIR): WikiCard[] {
  return scanMarkdownDir(dir, wikiFrontmatterSchema).flatMap(
    ({ slug, data, content }) => {
      const title = data.title?.trim() || slug;
      return extractWikiCards(content, slug, title).cards;
    }
  );
}

export function groupWikiByCategory(
  entries: readonly WikiEntry[]
): WikiCategoryGroup[] {
  const groups = new Map<string, WikiEntry[]>();
  for (const entry of entries) {
    const list = groups.get(entry.category) ?? [];
    list.push(entry);
    groups.set(entry.category, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([category, list]) => ({
      category,
      entries: list.sort((a, b) => a.title.localeCompare(b.title)),
    }));
}
