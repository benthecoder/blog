import { expect, test } from "@playwright/test";

test("colophon renders its sections and live examples", async ({ page }) => {
  await page.goto("/colophon");

  await expect(
    page.getByRole("heading", { name: "colophon", level: 1 })
  ).toBeVisible();
  for (const name of [
    "functionality",
    "typography",
    "css",
    "stack",
    "corners",
  ]) {
    await expect(page.getByRole("heading", { name, level: 2 })).toBeVisible();
  }
  // Opening and principles stay off the page until notes.ts has text.
  await expect(
    page.getByRole("heading", { name: "principles", level: 2 })
  ).toHaveCount(0);

  const content = page.locator("#content");
  await expect(
    content.locator('[data-preview-context="row"]').first()
  ).toBeVisible();
  await expect(content.locator("figure.photo-print")).toBeVisible();
  await expect(content.locator("aside.sidenote")).toHaveCount(1);

  const card = content.locator("details#card-1");
  await expect(card).not.toHaveAttribute("open", "");
  await card.locator("summary").click();
  await expect(card).toHaveAttribute("open", "");

  await expect(
    page.getByRole("group", { name: "ink" }).getByRole("button")
  ).toHaveCount(6);
});
