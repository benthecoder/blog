import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  categoryBreadcrumbs,
  getAllWikiCards,
  groupWikiByCategory,
  listWikiEntries,
  loadWikiPage,
} from "./wiki";

const tempDirs: string[] = [];

function makeTempWiki(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wiki-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("wiki loader", () => {
  it("returns empty list when directory does not exist", () => {
    expect(listWikiEntries("/nonexistent/wiki-dir")).toEqual([]);
    expect(loadWikiPage("tea", "/nonexistent/wiki-dir")).toBeNull();
  });

  it("loads pages, parses cards, groups by category, and splits breadcrumbs", () => {
    const dir = makeTempWiki();
    fs.writeFileSync(
      path.join(dir, "tea.md"),
      `---
title: Tea
category: beverages/tea
description: Camellia sinensis basics
lastUpdated: 2026-12-13
---

All true teas come from one plant.

## cards

Q: What plant produces true tea?
A: Camellia sinensis.
`
    );
    fs.writeFileSync(
      path.join(dir, "coffee.md"),
      `---
title: Coffee
category: beverages
---

Roasted seeds.
`
    );

    const entries = listWikiEntries(dir);
    expect(entries.map((e) => [e.slug, e.cardCount])).toEqual([
      ["coffee", 0],
      ["tea", 1],
    ]);

    const grouped = groupWikiByCategory(entries);
    expect(grouped.map((g) => g.category)).toEqual([
      "beverages",
      "beverages/tea",
    ]);
    expect(categoryBreadcrumbs("beverages/tea")).toEqual(["beverages", "tea"]);

    const page = loadWikiPage("tea", dir);
    expect(page?.title).toBe("Tea");
    expect(page?.cards).toHaveLength(1);
    expect(page?.bodyWithoutCards).not.toContain("## cards");

    expect(getAllWikiCards(dir)).toHaveLength(1);
  });
});
