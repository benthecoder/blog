import { expect, test, type Page } from "@playwright/test";

const POST = "/posts/shortsentences";

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(isMobile, "zen mode is a wide-screen reading mode");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(POST);
  await expect(page.locator("[data-toc-rail]")).toBeVisible();
  await expect(html(page)).toHaveAttribute("data-zen-ready", "");
});

const siteNav = (page: Page) =>
  page.getByRole("navigation", { name: "Site navigation" });
const chrome = (page: Page) => [
  siteNav(page),
  page.getByRole("navigation", { name: "Table of contents" }),
  page.getByRole("button", { name: /^Switch to (dark|light) mode$/ }),
  page.getByRole("button", { name: /^Change color palette/ }),
];
const html = (page: Page) => page.locator("html");

async function waitForSearchShortcut(page: Page) {
  await expect(
    page.locator("dialog[aria-label='Search posts']")
  ).toHaveAttribute("data-search-ready", "");
}

test("z hides everything but the article, and leaves it exactly where it was", async ({
  page,
}) => {
  const article = page.locator("article.prose");
  const before = await article.boundingBox();

  await page.keyboard.press("z");
  await expect(html(page)).toHaveAttribute("data-zen", "");
  for (const part of chrome(page)) await expect(part).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: /zen/i })).toHaveText(
    "Zen mode on"
  );
  expect(await article.boundingBox()).toEqual(before);

  await page.keyboard.press("z");
  await expect(html(page)).not.toHaveAttribute("data-zen");
  for (const part of chrome(page)) await expect(part).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /zen/i })).toHaveText(
    "Zen mode off"
  );
});

test("Escape leaves zen mode, and does nothing when it is off", async ({
  page,
}) => {
  await page.keyboard.press("Escape");
  await expect(html(page)).not.toHaveAttribute("data-zen");

  await page.keyboard.press("z");
  await expect(html(page)).toHaveAttribute("data-zen", "");
  await page.keyboard.press("Escape");
  await expect(html(page)).not.toHaveAttribute("data-zen");
  await expect(siteNav(page)).toBeVisible();
});

test("the key is ignored while typing, with a modifier, or in a dialog", async ({
  page,
}) => {
  await page.evaluate(() => {
    const field = document.createElement("textarea");
    field.id = "scratch-field";
    const editable = document.createElement("div");
    editable.id = "scratch-editable";
    editable.contentEditable = "true";
    document.body.append(field, editable);
  });
  for (const selector of ["#scratch-field", "#scratch-editable"]) {
    await page.locator(selector).focus();
    await page.keyboard.type("zzz");
    await expect(html(page)).not.toHaveAttribute("data-zen");
  }
  await expect(page.locator("#scratch-field")).toHaveValue("zzz");

  await page.locator("#scratch-field").blur();
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("Alt+z");
  await page.keyboard.press("Shift+z");
  await expect(html(page)).not.toHaveAttribute("data-zen");

  await waitForSearchShortcut(page);
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByRole("dialog", { name: "Search posts" });
  await expect(dialog.getByRole("combobox")).toBeFocused();
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press("z");
  await expect(html(page)).not.toHaveAttribute("data-zen");
});

test("it follows you to the next post, a reload, and waits out other pages", async ({
  page,
}) => {
  await page.keyboard.press("z");
  await expect(html(page)).toHaveAttribute("data-zen", "");

  // Soft navigation: the arrow keys step to the neighbouring post.
  const next = (await page
    .getByRole("navigation", { name: "More posts" })
    .getByRole("link")
    .first()
    .getAttribute("href"))!;
  await page.keyboard.press("ArrowLeft");
  await expect(page).toHaveURL(next);
  await expect(html(page)).toHaveAttribute("data-zen", "");
  await expect(siteNav(page)).toBeHidden();

  // A reload paints zen from the first frame: the attribute is there before
  // the page is interactive.
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-zen", "");

  // The archive is not a post, so it keeps its navigation...
  await page.goto("/posts");
  await expect(html(page)).not.toHaveAttribute("data-zen");
  await expect(siteNav(page)).toBeVisible();
  // ...and the next post is still quiet.
  await page.goto(POST);
  await expect(html(page)).toHaveAttribute("data-zen", "");
});

test("the command palette lists it by name and toggles it", async ({
  page,
}) => {
  await waitForSearchShortcut(page);
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByRole("dialog", { name: "Search posts" });
  const input = dialog.getByRole("combobox");
  await expect(input).toBeFocused();
  await expect(dialog.getByRole("option", { name: "Zen mode" })).toHaveCount(0);

  await input.fill("zen");
  const option = dialog.getByRole("option", { name: "Zen mode" });
  await expect(option).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(html(page)).toHaveAttribute("data-zen", "");

  // It is the way back for a mouse, too: the entry now says what it does.
  await page.keyboard.press("ControlOrMeta+k");
  await input.fill("zen");
  await dialog.getByRole("option", { name: "Exit zen mode" }).click();
  await expect(html(page)).not.toHaveAttribute("data-zen");
});

test("the entry is not offered off a post", async ({ page }) => {
  await page.goto("/posts");
  await waitForSearchShortcut(page);
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByRole("dialog", { name: "Search posts" });
  await dialog.getByRole("combobox").fill("zen");
  await expect(dialog.getByRole("option", { name: "Zen mode" })).toHaveCount(0);
});

test("the fade is dropped when motion is reduced", async ({ page }) => {
  const rail = page.getByRole("navigation", { name: "Table of contents" });
  const duration = () =>
    rail.evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(await duration()).not.toBe("0s");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await duration()).toBe("0s");
});

test("below the wide layout the page keeps its navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await page.keyboard.press("z");
  await expect(html(page)).not.toHaveAttribute("data-zen");
  await expect(siteNav(page)).toBeVisible();
});
