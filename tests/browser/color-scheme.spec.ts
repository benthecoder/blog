import { expect, test } from "@playwright/test";

/*
 * Safari's Adaptive Dark Mode recolours light pages that don't say they
 * choose their own colour scheme. On this blog it turned the ivory photo
 * prints dark while the paper texture behind them stayed light. `only light`
 * opts the light theme out; the blog's own dark theme declares `dark`.
 */
for (const theme of ["light", "dark"] as const) {
  test(`the ${theme} theme declares its colour scheme to the browser`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.addInitScript(
      (mode) => localStorage.setItem("theme", mode),
      theme
    );
    await page.goto("/posts/281026");
    const html = page.locator("html");
    await expect(html).toHaveClass(new RegExp(`(^|\\s)${theme}(\\s|$)`));

    await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute(
      "content",
      "only light"
    );
    // An inline color-scheme from next-themes would override the stylesheet.
    expect(
      await html.evaluate((el) => (el as HTMLElement).style.colorScheme)
    ).toBe("");
    expect(await html.evaluate((el) => getComputedStyle(el).colorScheme)).toBe(
      theme === "light" ? "light only" : "dark"
    );

    // The print's card stays ivory in both themes.
    const channels = await page
      .locator("figure.photo-print")
      .first()
      .evaluate((el) => {
        const ctx = document.createElement("canvas").getContext("2d")!;
        ctx.fillStyle = getComputedStyle(el).backgroundColor;
        ctx.fillRect(0, 0, 1, 1);
        return Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3));
      });
    expect(Math.min(...channels)).toBeGreaterThan(200);
  });
}
