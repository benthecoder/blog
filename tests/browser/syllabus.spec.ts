import { expect, test } from "@playwright/test";

test("syllabus renders current courses and fits a phone without overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/syllabus");

  await expect(
    page.getByRole("heading", { name: "syllabus", level: 1 })
  ).toBeVisible();
  await expect(page.locator("#now")).toBeVisible();
  await expect(
    page.getByRole("link", { name: /RLHF Book/ })
  ).toHaveAttribute("href", "https://rlhfbook.com/");

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
