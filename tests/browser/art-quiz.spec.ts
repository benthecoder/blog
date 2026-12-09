import { expect, test, type Page } from "@playwright/test";
import { ART_QUIZ_ARTISTS, artQuizWorks } from "@/config/artQuiz";

const artistOf = (src: string | null) => {
  const work = artQuizWorks.find((w) => w.image === src);
  const artist = ART_QUIZ_ARTISTS.find((a) => a.name === work?.artist);
  if (!artist) throw new Error(`no artist for ${src}`);
  return artist;
};

const names = (page: Page) => page.getByRole("list", { name: "Artists" });

async function currentArtist(page: Page) {
  return artistOf(
    await page.locator("[data-art-quiz-image]").getAttribute("src")
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto("/quiz/art");
});

test("every pick in the manifest belongs to a listed artist", () => {
  const listed = new Set(ART_QUIZ_ARTISTS.map((a) => a.name));
  const picks = ART_QUIZ_ARTISTS.flatMap((a) => a.picks).length;
  expect(artQuizWorks).toHaveLength(picks);
  for (const work of artQuizWorks) expect(listed).toContain(work.artist);
});

test("start needs at least two artists", async ({ page }) => {
  const start = page.getByRole("button", { name: "start" });
  await page.getByRole("button", { name: "none" }).click();
  await expect(start).toBeDisabled();
  await page.getByRole("button", { name: "all" }).click();
  await expect(start).toBeEnabled();
});

test("a wrong guess is struck out, then the right one reveals the work", async ({
  page,
}) => {
  await page.getByRole("button", { name: "start" }).click();
  await expect(page.getByText("1 of 10")).toBeVisible();
  const answer = await currentArtist(page);
  const wrong = ART_QUIZ_ARTISTS.find((a) => a.name !== answer.name)!;

  await names(page)
    .getByRole("button", { name: wrong.short, exact: true })
    .click();
  await expect(
    names(page).getByRole("button", { name: wrong.short, exact: true })
  ).toBeDisabled();
  await expect(page.getByRole("button", { name: "show answer" })).toBeVisible();

  await names(page)
    .getByRole("button", { name: answer.short, exact: true })
    .click();
  const reveal = page.getByRole("status", { name: "Answer" });
  await expect(reveal).toContainText("right, on try 2");
  await expect(reveal).toContainText(answer.name);
  await expect(reveal).toContainText(`you said ${wrong.short}`);
});

test("typed answers ignore case and accents, and ten rounds end on a score", async ({
  page,
}) => {
  await page.getByRole("button", { name: "start" }).click();
  for (let round = 1; round <= 10; round++) {
    await expect(page.getByText(`${round} of 10`)).toBeVisible();
    const answer = await currentArtist(page);
    const typed = answer.short
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    await page.getByRole("textbox", { name: "artist" }).fill(typed);
    await page.getByRole("button", { name: "answer" }).click();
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
