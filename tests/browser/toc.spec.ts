import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/views**", (route) =>
    route.fulfill({ json: { count: 0 } })
  );
});

test("the contents rail follows the section you are reading", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the rail is a wide-screen layout");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/posts/shortsentences");
  const rail = page.locator("[data-toc-rail]");
  const links = rail.getByRole("link");
  await expect(links.first()).toBeVisible();

  const index = 6;
  const id = (await links.nth(index).getAttribute("href"))!.slice(1);
  await page.evaluate((target) => {
    const top = document.getElementById(target)!.getBoundingClientRect().top;
    window.scrollBy(0, top - 60);
  }, id);

  await expect(links.nth(index)).toHaveAttribute("aria-current", "location");
  await expect(rail.locator("[aria-current]")).toHaveCount(1);
  // Only the anchor name changes: the tick points at the active entry.
  await expect(rail).toHaveCSS("--toc-anchor", `--toc-${index}`);
});

test("the tick glides, unless motion is reduced", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the rail is a wide-screen layout");
  test.skip(
    !(await page.evaluate(() => CSS.supports("anchor-name", "--a"))),
    "browsers without anchor positioning keep the bold line"
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/posts/shortsentences");
  const rail = page.locator("[data-toc-rail]");
  await expect(rail).toHaveAttribute("data-glide", "true");
  const transition = () =>
    rail.evaluate((el) => getComputedStyle(el, "::after").transitionDuration);

  expect(await transition()).not.toBe("0s");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await transition()).toBe("0s");
});

test("the rail carries only the active tick, with no scroll-progress hairline", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the rail is a wide-screen layout");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/posts/learning-programmers");
  const rail = page.locator("[data-toc-rail]");
  await expect(rail.getByRole("link").first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 3000));
  const before = await rail.evaluate(
    (el) => getComputedStyle(el, "::before").content
  );
  expect(before).toBe("none");
});

test("the last entry is active once the page reaches the bottom", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the rail is a wide-screen layout");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/posts/learning-programmers");
  const links = page.locator("[data-toc-rail]").getByRole("link");
  await expect(links.first()).toBeVisible();
  await page.evaluate(() =>
    window.scrollTo(0, document.documentElement.scrollHeight)
  );
  await expect(links.last()).toHaveAttribute("aria-current", "location");
  await expect(page.locator("[data-toc-rail] [aria-current]")).toHaveCount(1);
});
