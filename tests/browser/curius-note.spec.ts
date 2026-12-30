import { expect, test, type Page } from "@playwright/test";

// Uses the sample reading list served when no database is configured
// (utils/curiusFixture.ts). With a real database the page has its own saves,
// so these checks only assert placement, not fixture content.

async function geometry(page: Page) {
  return page.evaluate(() => {
    const note = document.querySelector<HTMLElement>(".curius-note");
    if (!note) return null;
    const box = note.getBoundingClientRect();
    const id = note.id.replace("curius-open-", "");
    const item = document
      .getElementById(`curius-hit-${id}`)
      ?.getBoundingClientRect();
    return {
      rail: note.classList.contains("curius-note--rail"),
      top: box.top,
      left: box.left,
      right: box.right,
      bottom: box.bottom,
      itemTop: item?.top ?? NaN,
      itemRight: item?.right ?? NaN,
      scrollable: note.scrollHeight > note.clientHeight,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    };
  });
}

async function openMark(page: Page, index: number) {
  const mark = page.locator(".curius-week-mark").nth(index);
  await mark.click();
  await expect(page.locator(".curius-note")).toBeVisible();
  return mark;
}

test.describe("curius margin note", () => {
  test.skip(
    ({ viewport }) => (viewport?.width ?? 0) < 1280,
    "the margin note is a wide-screen layout"
  );

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/curius");
    test.skip(
      (await page.locator(".curius-week-mark").count()) < 2,
      "needs saved links with highlights"
    );
  });

  test("opens beside its link, follows it on scroll, and stays in the viewport", async ({
    page,
  }) => {
    await openMark(page, 1);
    const note = page.locator(".curius-note--rail");
    await expect(note).toBeVisible();

    const opened = (await geometry(page))!;
    expect(opened.rail).toBe(true);
    // Beside the link: to its right, lined up with its top.
    expect(opened.left).toBeGreaterThanOrEqual(opened.itemRight);
    expect(Math.abs(opened.top - opened.itemTop)).toBeLessThan(2);
    expect(opened.right).toBeLessThanOrEqual(opened.viewportWidth);
    expect(opened.bottom).toBeLessThanOrEqual(opened.viewportHeight);

    // A long list of highlights scrolls inside the note.
    expect(opened.scrollable).toBe(true);
    await note.hover();
    await page.mouse.wheel(0, 300);
    await expect
      .poll(() => note.evaluate((n) => n.scrollTop))
      .toBeGreaterThan(0);

    await page.mouse.move(600, 400);
    await page.mouse.wheel(0, 300);
    await expect
      .poll(async () => {
        const g = (await geometry(page))!;
        return Math.abs(g.top - Math.max(g.itemTop, 0));
      })
      .toBeLessThan(2);
    const scrolled = (await geometry(page))!;
    expect(scrolled.bottom).toBeLessThanOrEqual(scrolled.viewportHeight);
    expect(Math.abs(scrolled.left - opened.left)).toBeLessThan(1);
  });

  test("closes with Escape and by clicking the highlight count again", async ({
    page,
  }) => {
    const mark = await openMark(page, 0);
    await expect(mark).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(page.locator(".curius-note")).toHaveCount(0);
    await expect(mark).toHaveAttribute("aria-expanded", "false");

    await mark.click();
    await expect(page.locator(".curius-note--rail")).toBeVisible();
    await mark.click();
    await expect(page.locator(".curius-note")).toHaveCount(0);
  });

  test("switches to the side sheet when the margin is too narrow", async ({
    page,
  }) => {
    await openMark(page, 0);
    await expect(page.locator(".curius-note--rail")).toBeVisible();
    await page.setViewportSize({ width: 1000, height: 800 });
    await expect(page.locator(".curius-note--sheet")).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator(".curius-note--rail")).toBeVisible();
  });
});

test("curius highlights open as a side sheet on phones", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phone layout");
  await page.goto("/curius");
  test.skip(
    (await page.locator(".curius-week-mark").count()) === 0,
    "needs saved links with highlights"
  );
  await page.locator(".curius-week-mark").first().click();
  const sheet = page.locator(".curius-note--sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("button", { name: "close" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".curius-note")).toHaveCount(0);
});
