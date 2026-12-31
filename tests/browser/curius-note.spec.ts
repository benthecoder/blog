import { expect, test, type Page } from "@playwright/test";

// Uses the sample reading list served when Playwright sets CURIUS_FIXTURE=1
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

    // The note ends inside the viewport, above the bottom edge.
    expect(opened.bottom).toBeLessThanOrEqual(opened.viewportHeight - 8);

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

  test("stays in the viewport after its link scrolls off the top", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 480 });
    await openMark(page, 1);
    await page.mouse.move(600, 300);
    await page.mouse.wheel(0, 2000);
    await expect
      .poll(async () => (await geometry(page))!.itemTop)
      .toBeLessThan(0);
    await expect
      .poll(async () => Math.round((await geometry(page))!.top))
      .toBeGreaterThanOrEqual(72);
    const g = (await geometry(page))!;
    expect(g.bottom).toBeLessThanOrEqual(g.viewportHeight);
    expect(g.scrollable).toBe(true);
  });

  test("keeps its place within the highlights when the page scrolls", async ({
    page,
  }) => {
    await page.evaluate(() => {
      document.body.style.minHeight = "3000px";
    });
    await openMark(page, 1);
    const note = page.locator(".curius-note--rail");
    await expect(note).toBeVisible();
    await note.evaluate(async (n) => {
      await Promise.all(
        n
          .getAnimations()
          .filter(
            (animation) =>
              animation instanceof CSSAnimation &&
              animation.animationName === "curius-note-rail-in"
          )
          .map((animation) => animation.finished)
      );
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      );
    });
    await note.evaluate((n) => {
      n.scrollTop = 300;
    });
    await expect.poll(() => note.evaluate((n) => n.scrollTop)).toBe(300);
    for (const y of [20, 60, 200]) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await expect
        .poll(async () => {
          const g = (await geometry(page))!;
          return Math.abs(g.top - Math.max(g.itemTop, 72));
        })
        .toBeLessThan(2);
      expect(await note.evaluate((n) => n.scrollTop)).toBe(300);
    }
  });

  test("keeps a short note beside its link near the bottom", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 480 });
    const last = page.locator(".curius-week-mark").last();
    await last.evaluate((e) =>
      window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 300)
    );
    await last.click();
    await expect(page.locator(".curius-note--rail")).toBeVisible();
    const g = (await geometry(page))!;
    expect(g.itemTop).toBeGreaterThan(200);
    expect(Math.abs(g.top - g.itemTop)).toBeLessThan(2);
    expect(g.bottom).toBeLessThanOrEqual(g.viewportHeight);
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
