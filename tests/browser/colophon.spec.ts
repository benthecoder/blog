import { expect, test } from "@playwright/test";

test("colophon renders its credits, functionality and corners", async ({
  page,
}) => {
  await page.goto("/colophon");

  await expect(
    page.getByRole("heading", { name: "colophon", level: 1 })
  ).toBeVisible();
  for (const name of ["functionality", "css", "corners"]) {
    await expect(page.getByRole("heading", { name, level: 2 })).toBeVisible();
  }
  await expect(
    page.locator("#content").getByRole("link", { name: "curius" })
  ).toHaveAttribute("href", "/curius");
  await expect(
    page.getByRole("group", { name: "ink" }).getByRole("button")
  ).toHaveCount(6);
});
