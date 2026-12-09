import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  ART_QUIZ_SCORING,
  artQuizWorks,
  MOVEMENTS,
  PAN_START,
  WIDE_RATIO,
} from "@/config/artQuiz";

const plain = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

async function currentArtist(page: Page) {
  const src = await page.locator("[data-art-quiz-image]").getAttribute("src");
  const work = artQuizWorks.find((w) => w.image === src);
  if (!work) throw new Error(`no work for ${src}`);
  return work.artist;
}

async function currentWork(page: Page) {
  const src = await page.locator("[data-art-quiz-image]").getAttribute("src");
  const work = artQuizWorks.find((w) => w.image === src);
  if (!work) throw new Error("no work for " + src);
  return work;
}

const opacityOf = (button: Locator) =>
  button.evaluate((el) => Number(getComputedStyle(el).opacity));

const field = (page: Page) => page.getByRole("combobox", { name: "artist" });
const movements = (page: Page) => page.getByRole("list", { name: "Movements" });
const chip = (page: Page, name: RegExp | string) =>
  movements(page).getByRole("button", { name });

test.beforeEach(async ({ page }) => {
  await page.goto("/quiz/art");
});

test("the manifest is a capped, sourced canon with image shapes", () => {
  expect(artQuizWorks.length).toBeGreaterThanOrEqual(900);
  expect(new Set(artQuizWorks.map((w) => w.id)).size).toBe(artQuizWorks.length);
  const perArtist = new Map<string, number>();
  for (const work of artQuizWorks) {
    expect(MOVEMENTS).toContain(work.movement);
    expect(work.image).toMatch(/^https:\/\//);
    expect(work.sourceUrl).toMatch(/^https:\/\//);
    expect(work.ratio).toBeGreaterThan(0.1);
    perArtist.set(work.artist, (perArtist.get(work.artist) ?? 0) + 1);
  }
  expect(Math.max(...perArtist.values())).toBeLessThanOrEqual(
    ART_QUIZ_SCORING.artistCap
  );
  const scrolls = artQuizWorks.filter(
    (w) => w.movement === "Chinese painting" && w.ratio > WIDE_RATIO
  );
  expect(scrolls.length).toBeGreaterThanOrEqual(3);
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
  const small = MOVEMENTS.map((name) => ({
    name,
    count: artQuizWorks.filter((w) => w.movement === name).length,
  })).sort((a, b) => a.count - b.count)[0]!;
  await page.getByRole("button", { name: "50" }).click();
  await chip(page, small.name.toLowerCase()).click();
  await expect(
    page.getByText(
      small.count + " works here, so the quiz is all " + small.count
    )
  ).toBeVisible();
  await page.getByRole("button", { name: "start" }).click();
  await expect(page.getByText("1 of " + small.count)).toBeVisible();
});

test("a wrong pick from the suggestions is struck out, then the typed answer reveals the work", async ({
  page,
}) => {
  await page.getByRole("button", { name: "start" }).click();
  await expect(page.getByText("1 of 10")).toBeVisible();
  const answer = await currentArtist(page);
  const wrong = artQuizWorks.find((w) => w.artist !== answer)!.artist;

  await field(page).fill(plain(wrong).toLowerCase());
  await page
    .getByRole("listbox", { name: "Matching artists" })
    .getByRole("option", { name: wrong, exact: true })
    .click();
  await expect(page.getByRole("list", { name: "Wrong guesses" })).toContainText(
    wrong
  );
  await expect(page.getByRole("button", { name: "show answer" })).toBeVisible();

  await field(page).fill(plain(answer).toUpperCase());
  await field(page).press("Enter");
  const reveal = page.getByRole("status", { name: "Answer" });
  await expect(reveal).toContainText("right, on try 2");
  await expect(reveal).toContainText(answer);
  await expect(reveal).toContainText(`you said ${wrong}`);
});

test("one movement keeps its artists on screen to click", async ({ page }) => {
  await chip(page, "ukiyo-e").click();
  await page.getByRole("button", { name: "start" }).click();
  const answer = await currentArtist(page);
  await page
    .getByRole("list", { name: "Artists" })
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
  const pan = page.locator("[data-art-quiz-pan]");
  const scroll = async () =>
    (await pan.count()) > 0 && (await currentWork(page)).ratio > 4;
  for (let i = 0; i < 50 && !(await scroll()); i++) {
    await field(page).fill(plain(await currentArtist(page)));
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
  const work = await currentWork(page);
  await expect(pan).toHaveAttribute("data-before", "true");
  const { left, width, view } = await pan.evaluate((el) => ({
    left: el.scrollLeft,
    width: el.scrollWidth,
    view: el.clientWidth,
  }));
  const begins = PAN_START[work.id];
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
  await expect(page.getByRole("list", { name: "Artists" })).toHaveCount(0);
  const viewport = page.viewportSize()!;
  for (let round = 1; round <= 10; round++) {
    await expect(page.getByText(`${round} of 10`)).toBeVisible();
    // Every work, a hanging scroll too, fits the screen without scrolling.
    const box = await page.locator("[data-art-quiz-image]").boundingBox();
    expect(box!.height).toBeLessThanOrEqual(viewport.height);
    const answer = await currentArtist(page);
    await field(page).fill(plain(answer).toLowerCase());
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
    await field(page).fill(plain(await currentArtist(page)));
    await field(page).press("Enter");
    await page
      .getByRole("button", {
        name: round < 10 ? "next" : "finish",
        exact: true,
      })
      .click();
  }
  const tiles = page.getByRole("list", { name: "Works" }).locator("li a");
  await expect(tiles).toHaveCount(10);
  const boxes = await tiles.evaluateAll((links) =>
    links.map((link) => {
      const [image, caption] = [...link.children].map((el) =>
        el.getBoundingClientRect()
      );
      return { image: image!, caption: caption! };
    })
  );
  const list = await page.getByRole("list", { name: "Works" }).boundingBox();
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
});
