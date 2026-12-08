import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/views**", (route) =>
    route.fulfill({ json: { count: 0 } })
  );
});

async function openPost(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/posts/shortsentences");
  await expect(page.locator(".floating-controls")).toBeVisible();
  await page.mouse.move(700, 500);
}

test("the corner controls step aside while you read down and return on scroll up", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "below lg the controls scroll away with the page");
  await openPost(page);
  test.skip(
    !(await page.evaluate(() =>
      CSS.supports("container-type", "scroll-state")
    )),
    "browsers without scroll-state queries keep the controls in place"
  );
  const controls = page.locator(".floating-controls");
  const palette = page.getByRole("button", { name: /^Change color palette/ });
  await expect(controls).toHaveCSS("opacity", "1");

  await page.mouse.wheel(0, 700);
  await expect(controls).toHaveCSS("opacity", "0");

  // Tabbing to a hidden control brings the pair back; leaving hides them again.
  await palette.focus();
  await expect(controls).toHaveCSS("opacity", "1");
  await palette.blur();
  await expect(controls).toHaveCSS("opacity", "0");

  await page.mouse.wheel(0, -120);
  await expect(controls).toHaveCSS("opacity", "1");

  // Jumping back to the top always shows them, whatever the last direction.
  await page.mouse.wheel(0, 700);
  await expect(controls).toHaveCSS("opacity", "0");
  await page.keyboard.press("Home");
  await expect(controls).toHaveCSS("opacity", "1");
});

test("the corner controls stay put when motion is reduced", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "below lg the controls scroll away with the page");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openPost(page);
  const controls = page.locator(".floating-controls");
  await page.mouse.wheel(0, 700);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(300);
  await expect(controls).toHaveCSS("opacity", "1");
  await expect(controls).toHaveCSS("translate", "none");
});
