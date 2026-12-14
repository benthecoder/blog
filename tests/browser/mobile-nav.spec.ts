import { expect, test } from "@playwright/test";

test("mobile menu unfurls with icon and label, closes on Escape, and respects reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const toggle = page.getByRole("button", { name: "Open menu" });
  const menu = page.locator("#site-nav-menu");

  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toHaveAttribute("aria-hidden", "true");

  await toggle.click();
  await expect(
    page.getByRole("button", { name: "Close menu" })
  ).toHaveAttribute("aria-expanded", "true");
  await expect(menu).toHaveAttribute("aria-hidden", "false");

  for (const label of [
    "archive",
    "random",
    "findme",
    "now",
    "curius",
    "syllabus",
    "library",
    "thoughts",
  ]) {
    await expect(menu.getByRole("link", { name: label })).toBeVisible();
  }

  // Pressing Escape closes the menu and restores focus to the toggle.
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();

  // Reduced motion drops the disclosure transition.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const duration = await menu.evaluate(
    (el) => getComputedStyle(el).transitionDuration
  );
  expect(duration).toBe("0s");
});

test("nested post routes mark archive active in site navigation", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "desktop rail check");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/posts/shortsentences");

  const nav = page.getByRole("navigation", { name: "Site navigation" });
  await expect(nav.getByRole("link", { name: "archive" })).toHaveAttribute(
    "aria-current",
    "page"
  );
});
