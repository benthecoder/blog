import { randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const WIKI_DIR = path.join(process.cwd(), "wiki");
let slug = "";

// Each test owns a gitignored page, so parallel projects cannot delete a page
// another test is still reading.
test.beforeEach(() => {
  slug = `zz-linkable-flashcards-${randomUUID()}`;
  mkdirSync(WIKI_DIR, { recursive: true });
  const intro = Array.from(
    { length: 20 },
    (_, i) => `Paragraph ${i + 1} above the flashcards.`
  ).join("\n\n");
  const cards = Array.from(
    { length: 16 },
    (_, i) => `Q: Question ${i + 1}?\nA: Answer ${i + 1}.`
  ).join("\n\n");
  writeFileSync(
    path.join(WIKI_DIR, `${slug}.md`),
    `---\ntitle: Linkable flashcards fixture\n---\n\n## Overview\n\n${intro}\n\n## cards\n\n${cards}\n`,
    { flag: "wx" }
  );
});

test.afterEach(() => {
  rmSync(path.join(WIKI_DIR, `${slug}.md`), { force: true });
});

test("a link to a flashcard scrolls to it and opens only that card", async ({
  page,
}) => {
  const hydrationErrors: string[] = [];
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /hydrat|didn't match|did not match/i.test(message.text())
    ) {
      hydrationErrors.push(message.text());
    }
  });
  const cards = page.locator("section[aria-label='Flashcards'] details");
  const second = page.locator("details#card-2");
  const fourth = page.locator("details#card-4");

  await page.goto(`/wiki/${slug}`);
  await expect(cards).toHaveCount(16);
  await expect(
    page.locator("section[aria-label='Flashcards'] details[open]")
  ).toHaveCount(0);
  await expect(second).toContainText("Question 2?");

  await page.goto("about:blank");
  await page.goto(`/wiki/${slug}#card-2`);
  await expect(second).toHaveAttribute("open", "");
  await expect(second.getByText("Answer 2.", { exact: true })).toBeVisible();
  await expect(second).toBeInViewport();
  await expect(second.locator("summary")).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect(
    page.locator("section[aria-label='Flashcards'] details[open]")
  ).toHaveCount(1);

  await page.evaluate(() => {
    window.location.hash = "card-4";
  });
  await expect(fourth).toHaveAttribute("open", "");
  await expect(fourth.getByText("Answer 4.", { exact: true })).toBeVisible();
  await expect(fourth).toBeInViewport();

  // A card opened by a link can still be closed by the reader.
  await fourth.locator("summary").click();
  await expect(fourth).not.toHaveAttribute("open", "");
  expect(hydrationErrors).toEqual([]);
});
