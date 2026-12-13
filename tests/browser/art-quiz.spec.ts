import fs from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { fold, QuizDeckSchema, type QuizItem } from "@/app/quiz/quiz";
import { ART_QUIZ_JSON } from "@/config/paths";

const artDeck: QuizItem[] = QuizDeckSchema.parse(
  JSON.parse(fs.readFileSync(ART_QUIZ_JSON, "utf8"))
);

async function currentItem(page: Page): Promise<QuizItem> {
  const src = await page.locator("[data-quiz-image]").getAttribute("src");
  const item = artDeck.find((w) => w.image === src);
  if (!item) throw new Error(`no item for ${src}`);
  return item;
}

const opacityOf = (button: Locator) =>
  button.evaluate((el) => Number(getComputedStyle(el).opacity));

const field = (page: Page) => page.getByRole("combobox", { name: "artist" });
const movements = (page: Page) => page.getByRole("list", { name: "movements" });
const chip = (page: Page, name: RegExp | string) =>
  movements(page).getByRole("button", { name });

test.beforeEach(async ({ page }) => {
  await page.goto("/quiz/art");
  await expect(page.getByRole("button", { name: "start" })).toBeEnabled();
});

test("setup has no empty state: all by default, one tap narrows, the last tap returns to all", async ({
  page,
}) => {
  await expect(page.getByRole("button", { name: "none" })).toHaveCount(0);
  // "all" sits beside the label, not inside the list of movements.
  const all = page.getByRole("button", { name: "all", exact: true });
  await expect(chip(page, "all")).toHaveCount(0);
  const ukiyo = chip(page, "ukiyo-e");
  const baroque = chip(page, "baroque");
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(ukiyo).toHaveAttribute("aria-pressed", "true");

  expect(await opacityOf(ukiyo)).toBe(1);
  expect(await opacityOf(baroque)).toBe(1);

  await ukiyo.click();
  await expect(all).toHaveAttribute("aria-pressed", "false");
  await expect(ukiyo).toHaveAttribute("aria-pressed", "true");
  await expect(baroque).toHaveAttribute("aria-pressed", "false");
  // Selected is full ink; unselected is clearly faded.
  await page.mouse.move(0, 0);
  expect(await opacityOf(ukiyo)).toBe(1);
  // The button eases to its faded ink, so wait for it to settle.
  await expect.poll(() => opacityOf(baroque)).toBeLessThanOrEqual(0.4);
  expect(await opacityOf(baroque)).toBeGreaterThanOrEqual(0.3);

  await baroque.click();
  await expect(baroque).toHaveAttribute("aria-pressed", "true");
  await ukiyo.click();
  await baroque.click();
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(baroque).toHaveAttribute("aria-pressed", "true");

  await ukiyo.click();
  await all.click();
  await expect(ukiyo).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "start" })).toBeEnabled();
});

test("the question count is what was chosen, capped by the pool", async ({
  page,
}) => {
  await page.getByRole("button", { name: "25" }).click();
  await page.getByRole("button", { name: "start" }).click();
  await expect(page.getByText("1 of 25")).toBeVisible();
  await page.getByRole("button", { name: "← setup" }).click();

  // A small movement has fewer works than 50: say so, and ask for all of them.
  const counts = new Map<string, number>();
  for (const item of artDeck) {
    counts.set(item.group, (counts.get(item.group) ?? 0) + 1);
  }
  const [name, count] = [...counts.entries()].sort((a, b) => a[1] - b[1])[0]!;
  await page.getByRole("button", { name: "50" }).click();
  await chip(page, name.toLowerCase()).click();
  await expect(
    page.getByText(`${count} works here, so the quiz is all ${count}`)
  ).toBeVisible();
  await page.getByRole("button", { name: "start" }).click();
  await expect(page.getByText(`1 of ${count}`)).toBeVisible();
});

test("a wrong pick from the suggestions is struck out, then the typed answer reveals the work", async ({
  page,
}) => {
  await page.getByRole("button", { name: "start" }).click();
  await expect(page.getByText("1 of 10")).toBeVisible();
  const answer = (await currentItem(page)).answer;
  const wrong = artDeck.find((w) => w.answer !== answer)!.answer;

  await field(page).fill(fold(wrong));
  await page
    .getByRole("listbox", { name: "Matching choices" })
    .getByRole("option", { name: wrong, exact: true })
    .click();
  await expect(page.getByRole("list", { name: "Wrong guesses" })).toContainText(
    wrong
  );
  await expect(page.getByRole("button", { name: "show answer" })).toBeVisible();

  await field(page).fill(fold(answer).toUpperCase());
  await field(page).press("Enter");
  const reveal = page.getByRole("status", { name: "Answer" });
  await expect(reveal).toContainText("right, on try 2");
  await expect(reveal).toContainText(answer);
  await expect(reveal).toContainText(`you said ${wrong}`);
});

test("one movement keeps its artists on screen to click", async ({ page }) => {
  await chip(page, "ukiyo-e").click();
  await page.getByRole("button", { name: "start" }).click();
  const answer = (await currentItem(page)).answer;
  await page
    .getByRole("list", { name: "Choices" })
    .getByRole("button", { name: answer, exact: true })
    .click();
  await expect(page.getByRole("status", { name: "Answer" })).toContainText(
    "right"
  );
});

test("a handscroll opens at its reading end in a frame that pans", async ({
  page,
}) => {
  await chip(page, "chinese painting").click();
  await page.getByRole("button", { name: "50" }).click();
  await page.getByRole("button", { name: "start" }).click();

  // A true handscroll, several times wider than it is tall.
  const pan = page.locator("[data-quiz-pan]");
  const scroll = async () =>
    (await pan.count()) > 0 && (await currentItem(page)).ratio > 4;
  for (let i = 0; i < 50 && !(await scroll()); i++) {
    await field(page).fill(fold((await currentItem(page)).answer));
    await field(page).press("Enter");
    await page
      .getByRole("button", { name: /^(next|finish)$/, exact: true })
      .click();
  }
  await expect(pan).toBeVisible();

  const room = await pan.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(room).toBeGreaterThan(200);
  // Chinese handscrolls read right to left, so more lies to the left. The
  // frame opens past the frontispiece and colophons, which can name the artist.
  const item = await currentItem(page);
  await expect(pan).toHaveAttribute("data-before", "true");
  const { left, width, view } = await pan.evaluate((el) => ({
    left: el.scrollLeft,
    width: el.scrollWidth,
    view: el.clientWidth,
  }));
  const begins = item.pan?.start;
  const expected =
    begins === undefined ? room / 2 : Math.max(0, width * (1 - begins) - view);
  expect(Math.abs(left - expected)).toBeLessThan(4);
  // Where an inscription sits first, the right-hand edge is out of view.
  const hidden = begins !== undefined && begins > 0.1 ? 0.05 * width : 0;
  expect(left).toBeLessThanOrEqual(room - hidden + 1);

  await pan.evaluate((el) => el.scrollTo({ left: 0 }));
  await expect(pan).toHaveAttribute("data-after", "true");
  await expect(pan).not.toHaveAttribute("data-before", "true");

  const box = await pan.boundingBox();
  const viewport = page.viewportSize();
  expect(box!.width).toBeLessThanOrEqual(viewport!.width);
  expect(box!.height).toBeGreaterThan(120);
});

test("typed answers ignore case and accents, and ten rounds end on a score", async ({
  page,
}) => {
  await page.getByRole("button", { name: "start" }).click();
  await expect(page.getByRole("list", { name: "Choices" })).toHaveCount(0);
  const viewport = page.viewportSize()!;
  for (let round = 1; round <= 10; round++) {
    await expect(page.getByText(`${round} of 10`)).toBeVisible();
    // Every work, a hanging scroll too, fits the screen without scrolling.
    const box = await page.locator("[data-quiz-image]").boundingBox();
    expect(box!.height).toBeLessThanOrEqual(viewport.height);
    const answer = (await currentItem(page)).answer;
    await field(page).fill(fold(answer));
    await field(page).press("Enter");
    await expect(page.getByRole("status", { name: "Answer" })).toContainText(
      "right"
    );
    await page
      .getByRole("button", {
        name: round < 10 ? "next" : "finish",
        exact: true,
      })
      .click();
  }
  await expect(page.getByRole("region", { name: "Score" })).toContainText(
    "10 / 10"
  );
  await expect(page.getByRole("button", { name: "again" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^home$/ })).toHaveCount(0);
});

test("the end screen sets works in justified rows, captions on each image's left edge", async ({
  page,
}) => {
  await chip(page, "chinese painting").click();
  await chip(page, /^impressionism$/).click();
  await page.getByRole("button", { name: "start" }).click();
  for (let round = 1; round <= 10; round++) {
    await field(page).fill(fold((await currentItem(page)).answer));
    await field(page).press("Enter");
    await page
      .getByRole("button", {
        name: round < 10 ? "next" : "finish",
        exact: true,
      })
      .click();
  }
  const tiles = page.getByRole("list", { name: "Items" }).locator("li button");
  await expect(tiles).toHaveCount(10);
  const boxes = await tiles.evaluateAll((buttons) =>
    buttons.map((button) => {
      const [image, caption] = [...button.children].map((el) =>
        el.getBoundingClientRect()
      );
      return { image: image!, caption: caption! };
    })
  );
  const list = await page.getByRole("list", { name: "Items" }).boundingBox();
  const rows = new Map<number, { heights: number[]; right: number }>();
  for (const { image, caption } of boxes) {
    expect(Math.abs(caption.left - image.left)).toBeLessThan(1);
    expect(image.height).toBeGreaterThan(60);
    const top = Math.round(image.top);
    const row = rows.get(top) ?? { heights: [], right: 0 };
    rows.set(top, {
      heights: [...row.heights, image.height],
      right: Math.max(row.right, image.right),
    });
  }
  const ordered = [...rows.entries()].sort(([a], [b]) => a - b);
  for (const [, { heights }] of ordered)
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1.5);
  // Every row but the last runs flush to the right edge.
  for (const [, { right }] of ordered.slice(0, -1))
    expect(Math.abs(list!.x + list!.width - right)).toBeLessThan(2);

  // Clicking a summary tile opens its museum placard dialog.
  await tiles.first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("gallery filters by movement and search, and opens a museum placard", async ({
  page,
}) => {
  await page.goto("/quiz/art/gallery");
  const tiles = page
    .getByRole("list", { name: "Gallery works" })
    .locator("li button");
  await expect(tiles.first()).toBeVisible();

  await page
    .getByRole("searchbox", { name: "filter by artist or title" })
    .fill("mona lisa");
  await expect(tiles).toHaveCount(1);
  await tiles.first().click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Leonardo da Vinci");
  await expect(dialog).toContainText("Mona Lisa");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
