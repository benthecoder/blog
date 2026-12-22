import fs from "fs";
import { describe, expect, it } from "vitest";
import { KNOWLEDGE_MAP_JSON, KNOWLEDGE_MAP_NODES_JSON } from "@/config/paths";
import type { KnowledgeMapOutput } from "@/types/knowledgeMap";
import { getWikiEntries, loadWikiPage } from "@/utils/wiki/wiki";
import { getPostContent, getPostMetadata, getPostSlugs } from "./posts";
import { getRecipeContent, getRecipeMetadata } from "./recipes";

const INTERNAL_LINK_RE = /\]\(\/(posts|recipes|wiki)\/([^)#?\s/]+)/g;
const WIKI_STATIC_SUBROUTES = new Set(["review"]);

function findBrokenLinks(
  docs: Array<{ source: string; content: string }>,
  targets: {
    posts: Set<string>;
    recipes: Set<string>;
    wiki: Set<string>;
  }
): string[] {
  return docs.flatMap(({ source, content }) =>
    [...content.matchAll(INTERNAL_LINK_RE)]
      .filter(([, kind, slug]) => {
        if (!kind || !slug) return false;
        if (kind === "wiki" && WIKI_STATIC_SUBROUTES.has(slug)) return false;
        return !targets[kind as keyof typeof targets].has(slug);
      })
      .map(([, kind, slug]) => `${source} -> /${kind}/${slug}`)
  );
}

describe("site links", () => {
  it("links every knowledge map point to a published post", () => {
    const slugs = new Set(getPostMetadata().map((post) => post.slug));
    const map: KnowledgeMapOutput = JSON.parse(
      fs.readFileSync(KNOWLEDGE_MAP_JSON, "utf8")
    );
    const missing = map.data
      .map((node) => node.postSlug)
      .filter((slug) => !slugs.has(slug));
    expect(missing).toEqual([]);
  });

  it("labels every non-noise cluster in the browser knowledge map", () => {
    const nodes = JSON.parse(
      fs.readFileSync(KNOWLEDGE_MAP_NODES_JSON, "utf8")
    ) as {
      data: Array<{ cluster: number }>;
      clusterLabels?: Record<string, string>;
    };
    const labels = nodes.clusterLabels ?? {};
    const clusterIds = [
      ...new Set(
        nodes.data.map((node) => node.cluster).filter((id) => id !== -1)
      ),
    ];
    const missing = clusterIds.filter((id) => {
      const label = labels[String(id)]?.trim() ?? "";
      return !label || /^Cluster -?\d+$/.test(label);
    });
    expect(clusterIds.length).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });

  it("points internal post, recipe, and wiki links at published content", () => {
    const postSlugs = getPostSlugs();
    const recipeSlugs = getRecipeMetadata().map((recipe) => recipe.slug);
    const wikiSlugs = getWikiEntries().map((entry) => entry.slug);

    const docs = [
      ...postSlugs.map((slug) => ({
        source: `posts/${slug}`,
        content: getPostContent(slug).content,
      })),
      ...recipeSlugs.map((slug) => ({
        source: `recipes/${slug}`,
        content: getRecipeContent(slug).content,
      })),
      ...wikiSlugs.flatMap((slug) => {
        const page = loadWikiPage(slug);
        return page ? [{ source: `wiki/${slug}`, content: page.content }] : [];
      }),
    ];

    const broken = findBrokenLinks(docs, {
      posts: new Set(postSlugs),
      recipes: new Set(recipeSlugs),
      wiki: new Set(wikiSlugs),
    });
    expect(broken).toEqual([]);
  });

  it("pairs every wiki card question with a non-empty answer", () => {
    const malformed = getWikiEntries().flatMap((entry) => {
      const page = loadWikiPage(entry.slug);
      if (!page) return [];
      const cardsSection = page.content.match(
        /^##\s+cards\s*$([\s\S]*?)(?=^##\s+|(?![\s\S]))/im
      )?.[1];
      if (!cardsSection) return [];
      const qCount = [...cardsSection.matchAll(/^Q:\s*\S/gm)].length;
      return page.cards.length === qCount
        ? []
        : [
            `wiki/${entry.slug}: ${qCount} Q: lines but ${page.cards.length} valid cards`,
          ];
    });
    expect(malformed).toEqual([]);
  });
});
