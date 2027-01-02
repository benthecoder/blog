import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const WIKI_DIR = path.join(process.cwd(), "wiki");
const FIXTURE_SLUG = "zz-view-transition-fixture";
const FIXTURE = path.join(WIKI_DIR, `${FIXTURE_SLUG}.md`);

const named = (page: Page) =>
  expect.poll(() => page.locator("[data-lift], [data-unfold]").count());

async function settled(page: Page) {
  await page.waitForFunction(() => document.getAnimations().length === 0);
}

test.describe("sketch viewer lift", () => {
  test("a drawing lifts into the viewer and settles back, leaving no names", async ({
    page,
  }) => {
    await page.goto("/sketch");
    const thumbs = page.locator("button:has(img)");
    const dialog = page.locator("dialog.cursor-crosshair, dialog.z-50");
    await expect(thumbs.first().locator("img")).toBeVisible();

    await thumbs.nth(1).click();
    await expect(dialog).toHaveAttribute("open", "");
    await settled(page);
    await expect(dialog.locator("img[data-sketch-view]")).toBeVisible();
    await named(page).toBe(0);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await settled(page);
    await named(page).toBe(0);
    await expect(thumbs.nth(1)).toBeFocused();

    // Backdrop click closes too.
    await thumbs.first().click();
    await expect(dialog).toHaveAttribute("open", "");
    await settled(page);
    await page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();
    await settled(page);
    await named(page).toBe(0);

    // The screen-reader close button.
    await thumbs.first().click();
    await expect(dialog).toHaveAttribute("open", "");
    await settled(page);
    await dialog
      .getByRole("button", { name: "Close sketch" })
      .dispatchEvent("click");
    await expect(dialog).toBeHidden();
    await settled(page);
    await named(page).toBe(0);
  });

  test("closing while the drawing is still lifting leaves no names", async ({
    page,
  }) => {
    await page.goto("/sketch");
    const thumb = page.locator("button:has(img)").first();
    await expect(thumb.locator("img")).toBeVisible();
    await thumb.click();
    const dialog = page.locator("dialog.cursor-crosshair, dialog.z-50");
    await expect(dialog).toHaveAttribute("open", "");
    // Escape while the drawing is still on its way into the viewer.
    // Hold the lift mid-flight where there is one. Without the drawing's
    // pixels (images are not served in CI) the viewer opens without a lift.
    await dialog.evaluate(() =>
      document.getAnimations().forEach((animation) => animation.pause())
    );
    await page.keyboard.press("Escape");
    await page.evaluate(() =>
      document.getAnimations().forEach((animation) => animation.play())
    );
    await expect(dialog).toBeHidden();
    await settled(page);
    await named(page).toBe(0);
    await expect(dialog).toBeHidden();
  });

  test("with reduced motion the viewer opens and closes without a lift", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/sketch");
    const thumb = page.locator("button:has(img)").first();
    await thumb.click();
    const dialog = page.locator("dialog.cursor-crosshair, dialog.z-50");
    await expect(dialog).toHaveAttribute("open", "");
    await named(page).toBe(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await named(page).toBe(0);
  });
});

test.describe("post image lift", () => {
  test("a post image lifts into its viewer and back, leaving no names", async ({
    page,
  }) => {
    await page.goto("/posts/150225");
    const trigger = page
      .getByRole("button", { name: /^Expand image:/ })
      .first();
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();
    await settled(page);
    // While open, only the viewer image keeps the name, ready to settle back.
    expect(
      await page
        .locator(
          ":not(dialog) > [data-lift], [data-lift]:not(dialog img), [data-unfold]"
        )
        .count()
    ).toBe(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await settled(page);
    await named(page).toBe(0);
  });
});

test.describe("wiki flashcards", () => {
  test.beforeAll(() => {
    mkdirSync(WIKI_DIR, { recursive: true });
    try {
      writeFileSync(
        FIXTURE,
        [
          "---",
          "title: View transition fixture",
          "description: Flashcards for the details transition test",
          "---",
          "",
          "A note above the cards.",
          "",
          "## cards",
          "",
          "Q: What does a scoped view transition capture?",
          "A: The element it starts on and its descendants.",
          "",
          "Q: What happens without element-scoped support?",
          "A: The browser toggles the details natively.",
          "",
          "Q: Does reduced motion animate?",
          "A: No, the toggle is instant.",
          "",
        ].join("\n"),
        { flag: "wx" }
      );
    } catch (error) {
      // Another project wrote it first.
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  });

  test("a flashcard opens and closes, by click and by keyboard, leaving no names", async ({
    page,
  }) => {
    await page.goto(`/wiki/${FIXTURE_SLUG}`);
    const cards = page.locator("section[aria-label='Flashcards'] details");
    await expect(cards).toHaveCount(3);
    const first = cards.first();

    await first.locator("summary").click();
    await expect(first).toHaveAttribute("open", "");
    await settled(page);
    await named(page).toBe(0);

    await first.locator("summary").click();
    await expect(first).not.toHaveAttribute("open", "");
    await settled(page);
    await named(page).toBe(0);

    await first.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(first).toHaveAttribute("open", "");
    await settled(page);
    await page.keyboard.press("Space");
    await expect(first).not.toHaveAttribute("open", "");
    await settled(page);
    await named(page).toBe(0);
  });

  test("rapid clicks leave the card in a consistent state", async ({
    page,
  }) => {
    await page.goto(`/wiki/${FIXTURE_SLUG}`);
    const cards = page.locator("section[aria-label='Flashcards'] details");
    const second = cards.nth(1);
    const summary = second.locator("summary");
    await summary.click();
    await summary.click();
    await summary.click();
    await settled(page);
    await expect(second).toHaveAttribute("open", "");
    await named(page).toBe(0);
    // Other cards are untouched.
    await expect(cards.first()).not.toHaveAttribute("open", "");
    await expect(cards.nth(2)).not.toHaveAttribute("open", "");
  });
});

test.describe("mobile Contents", () => {
  test("Contents opens and closes over the article, leaving no names", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "Contents is the narrow-screen layout");
    await page.goto("/posts/shortsentences");
    const toc = page.locator("details[data-toc]");
    await expect(toc).toBeVisible();
    const article = page.locator("article").first();
    const before = (await article.boundingBox())!.y;

    await toc.locator("summary").click();
    await expect(toc).toHaveAttribute("open", "");
    await settled(page);
    expect((await article.boundingBox())!.y).toBeGreaterThan(before);
    await named(page).toBe(0);

    // A link inside the open list still navigates.
    const link = toc.getByRole("link").nth(1);
    const href = (await link.getAttribute("href"))!;
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));

    await toc.locator("summary").click();
    await expect(toc).not.toHaveAttribute("open", "");
    await settled(page);
    await named(page).toBe(0);
  });

  test("opening Contents does not flash or distort the header above it", async ({
    page,
    isMobile,
    browserName,
  }) => {
    test.skip(
      !isMobile || browserName !== "chromium",
      "Contents is the narrow-screen layout; CDP screencast requires Chromium"
    );
    await page.goto("/posts/shortsentences");
    const toc = page.locator("details[data-toc]");
    await expect(toc).toBeVisible();
    await toc.locator("summary").scrollIntoViewIfNeeded();
    const box = (await toc.boundingBox())!;
    const clipHeight = Math.max(100, Math.floor(box.y) - 10);
    const viewport = page.viewportSize()!;

    const cdp = await page.context().newCDPSession(page);
    const frames: Buffer[] = [];
    const firstFrame = Promise.withResolvers<void>();
    cdp.on("Page.screencastFrame", async (event) => {
      frames.push(Buffer.from(event.data, "base64"));
      firstFrame.resolve();
      await cdp.send("Page.screencastFrameAck", {
        sessionId: event.sessionId,
      });
    });
    await cdp.send("Page.startScreencast", {
      format: "png",
      everyNthFrame: 1,
    });
    await firstFrame.promise;
    const baselineIndex = frames.length - 1;

    await toc.locator("summary").click();
    await expect(toc).toHaveAttribute("open", "");
    await settled(page);
    await cdp.send("Page.stopScreencast");

    const baseMeta = await sharp(frames[baselineIndex]).metadata();
    const scale = (baseMeta.width ?? viewport.width) / viewport.width;
    const cropH = Math.min(
      baseMeta.height ?? clipHeight,
      Math.round(clipHeight * scale)
    );
    const baseRaw = await sharp(frames[baselineIndex])
      .extract({ left: 0, top: 0, width: baseMeta.width!, height: cropH })
      .raw()
      .toBuffer({ resolveWithObject: true });

    let maxChanged = 0;
    for (const frame of frames.slice(baselineIndex + 1)) {
      const frameRaw = await sharp(frame)
        .extract({ left: 0, top: 0, width: baseMeta.width!, height: cropH })
        .raw()
        .toBuffer();

      let changed = 0;
      for (let i = 0; i < baseRaw.data.length; i += baseRaw.info.channels) {
        const dr = Math.abs((baseRaw.data[i] ?? 0) - (frameRaw[i] ?? 0));
        const dg = Math.abs(
          (baseRaw.data[i + 1] ?? 0) - (frameRaw[i + 1] ?? 0)
        );
        const db = Math.abs(
          (baseRaw.data[i + 2] ?? 0) - (frameRaw[i + 2] ?? 0)
        );
        if (dr > 15 || dg > 15 || db > 15) {
          changed++;
        }
      }
      if (changed > maxChanged) maxChanged = changed;
    }

    expect(maxChanged).toBeLessThan(500);
  });
});
