import { expect, test, type Page } from "@playwright/test";
import { ART_QUIZ_SCORING, artQuizWorks, MOVEMENTS } from "@/config/artQuiz";

const plain = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

async function currentArtist(page: Page) {
  const src = await page.locator("[data-art-quiz-image]").getAttribute("src");
  const work = artQuizWorks.find((w) => w.image === src);
  if (!work) throw new Error(`no work for ${src}`);
  return work.artist;
}

const field = (page: Page) => page.getByRole("combobox", { name: "artist" });

test.beforeEach(async ({ page }) => {
  await page.goto("/quiz/art");
});

test("the manifest is a capped, sourced canon", () => {
  expect(artQuizWorks.length).toBeGreaterThanOrEqual(900);
  expect(new Set(artQuizWorks.map((w) => w.id)).size).toBe(artQuizWorks.length);
  const perArtist = new Map<string, number>();
  for (const work of artQuizWorks) {
    expect(MOVEMENTS).toContain(work.movement);
    expect(work.image).toMatch(/^https:\/\//);
    expect(work.sourceUrl).toMatch(/^https:\/\//);
    perArtist.set(work.artist, (perArtist.get(work.artist) ?? 0) + 1);
  }
  expect(Math.max(...perArtist.values())).toBeLessThanOrEqual(
    ART_QUIZ_SCORING.artistCap
  );
});

test("start needs at least two artists", async ({ page }) => {
  const start = page.getByRole("button", { name: "start" });
  await page.getByRole("button", { name: "none" }).click();
  await expect(start).toBeDisabled();
  await page
    .getByRole("list", { name: "Movements" })
    .getByRole("button", { name: /^ukiyo-e/ })
    .click();
  await expect(start).toBeEnabled();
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
  await page.getByRole("button", { name: "none" }).click();
  await page
    .getByRole("list", { name: "Movements" })
    .getByRole("button", { name: /^ukiyo-e/ })
    .click();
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

test("typed answers ignore case and accents, and ten rounds end on a score", async ({
  page,
}) => {
  await page.getByRole("button", { name: "start" }).click();
  await expect(page.getByRole("list", { name: "Artists" })).toHaveCount(0);
  for (let round = 1; round <= 10; round++) {
    await expect(page.getByText(`${round} of 10`)).toBeVisible();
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
  await expect(page.getByText("10 of 10")).toBeVisible();
  await expect(page.getByRole("button", { name: "again" })).toBeVisible();
});
