import { expect, test } from "@playwright/test";

test("preview follows placement, stays hoverable and dismisses with Escape", async ({
  page,
  isMobile,
}) => {
  test.skip(
    isMobile,
    "Touch links navigate; hover previews are a pointer interaction."
  );
  await page.goto("/design");
  const trigger = page.getByRole("link", {
    name: "inline preview",
    exact: true,
  });
  // Leave room to place the same real trigger against either viewport edge.
  await page.evaluate(() => {
    document.body.style.paddingBottom = "100vh";
  });
  await trigger.evaluate((element) =>
    element.scrollIntoView({ block: "start" })
  );
  await trigger.focus();
  const tooltip = page.getByRole("tooltip");
  const card = tooltip.locator(".post-link-preview");
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toHaveAttribute("data-placement", /^bottom/);
  const bottomOrigin = await card.evaluate(
    (element) => getComputedStyle(element).transformOrigin.split(" ")[1]
  );
  expect(parseFloat(bottomOrigin)).toBe(0);
  await page.keyboard.press("Escape");
  await expect(tooltip).not.toBeVisible();
  await trigger.blur();
  await trigger.evaluate((element) =>
    element.scrollIntoView({ block: "center" })
  );
  await trigger.hover();
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toHaveAttribute("data-placement", /^top/);
  const linkRect = (await trigger.boundingBox())!;
  const tooltipRect = (await tooltip.boundingBox())!;
  const from = {
    x: linkRect.x + linkRect.width / 2,
    y: linkRect.y + linkRect.height / 2,
  };
  const to = {
    x: tooltipRect.x + tooltipRect.width / 2,
    y: tooltipRect.y + tooltipRect.height / 2,
  };
  // Exercise the gap between the link and the preview, not just the endpoints.
  for (let step = 1; step <= 10; step++) {
    await page.mouse.move(
      from.x + ((to.x - from.x) * step) / 10,
      from.y + ((to.y - from.y) * step) / 10
    );
    await expect(tooltip).toBeVisible();
  }
  await expect(card).toHaveAttribute("data-status", "open");
  const origin = await card.evaluate((element) => ({
    y: parseFloat(getComputedStyle(element).transformOrigin.split(" ")[1]),
    height: element.getBoundingClientRect().height,
  }));
  expect(origin.y).toBeCloseTo(origin.height, 0);
  await page.keyboard.press("Escape");
  await expect(tooltip).not.toBeVisible();
});

test("only one preview is open at a time", async ({ page, isMobile }) => {
  test.skip(
    isMobile,
    "Touch links navigate; hover previews are a pointer interaction."
  );
  await page.goto("/posts");
  const links = page.locator("main a[href^='/posts/']");
  const tooltips = page.getByRole("tooltip");
  // Skim up the list and back down, pausing on each title the way a reader
  // does. Each pause outlasts the open delay and the previous card's exit.
  const order = [7, 6, 5, 4, 3, 2, 1, 0, 1, 2, 3, 4, 5, 6, 7];
  for (const index of order) {
    const box = (await links.nth(index).boundingBox())!;
    await page.mouse.move(box.x + 12, box.y + box.height / 2, { steps: 6 });
    await expect(tooltips).toHaveCount(1);
  }
});

test("the same preview card stays mounted when moving between titles", async ({
  page,
  isMobile,
}) => {
  test.skip(
    isMobile,
    "Touch links navigate; hover previews are a pointer interaction."
  );
  await page.goto("/posts");
  const links = page.locator("main a[href^='/posts/']");
  const tooltip = page.getByRole("tooltip");
  await links.nth(2).hover();
  await expect(tooltip).toBeVisible();
  const handle = await tooltip.elementHandle();
  const firstTitle = await tooltip.locator("p").first().textContent();
  expect(handle).toBeTruthy();
  await links.nth(3).hover();
  await expect(tooltip).toBeVisible();
  expect(await handle!.evaluate((element) => element.isConnected)).toBe(true);
  await expect(tooltip.locator("p").first()).not.toHaveText(firstTitle ?? "");
});

test("the rail preview sits in the gutter, not over the titles", async ({
  page,
  isMobile,
}) => {
  test.skip(
    isMobile,
    "The rail needs a wide gutter; phones fall back to a floating card."
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/posts");
  const link = page.locator("main a[href^='/posts/']").nth(3);
  await link.hover({ position: { x: 16, y: 8 } });
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toHaveAttribute("data-layout", "rail");
  const linkBox = (await link.boundingBox())!;
  const tipBox = (await tooltip.boundingBox())!;
  expect(tipBox.x).toBeGreaterThanOrEqual(linkBox.x + linkBox.width - 1);
});

test("reduced motion removes preview scaling and respects live preference changes", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/design");
  await page.getByRole("link", { name: "inline preview", exact: true }).focus();
  const card = page.getByRole("tooltip").locator(".post-link-preview");
  await expect(card).toBeVisible();
  await expect(card).toHaveCSS("transform", "none");
  await expect(card).toHaveCSS("transition-property", "opacity");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(card).toHaveCSS("transition-property", "opacity, transform");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(card).toHaveCSS("transform", "none");
});

test("a failed lazy preview retries on the next focus without blocking its link", async ({
  page,
}) => {
  let requests = 0;
  await page.route("**/api/post-preview/ask", async (route) => {
    if (++requests === 1)
      await route.fulfill({ status: 503, body: "Unavailable" });
    else
      await route.fulfill({
        json: {
          slug: "ask",
          title: "Ask For What You Want",
          date: "2024-01-10",
          excerpt: "Ask for what you want.",
        },
      });
  });
  await page.goto("/design");
  const trigger = page.getByRole("link", {
    name: "fetched preview",
    exact: true,
  });
  const failedResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/post-preview/ask") &&
      response.status() === 503
  );
  await trigger.focus();
  await failedResponse;
  // Give the component's response handlers a render turn before refocusing.
  // The preview deliberately does not consume a failed response's body.
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  );
  await expect(trigger).toHaveAttribute("href", "/posts/ask");
  await trigger.blur();
  await trigger.focus();
  await expect(page.getByRole("tooltip")).toContainText(
    "Ask For What You Want"
  );
});

for (const theme of ["light", "dark"]) {
  test(`preview text has readable contrast across all palettes in ${theme} mode`, async ({
    page,
  }) => {
    await page.addInitScript(
      (mode) => localStorage.setItem("theme", mode),
      theme
    );
    await page.goto("/design");
    await page
      .getByRole("link", { name: "inline preview", exact: true })
      .focus();
    const card = page.getByRole("tooltip").locator(".post-link-preview");
    await expect(card).toHaveAttribute("data-status", "open");
    for (const palette of [
      "indigo",
      "olive",
      "gold",
      "steel",
      "vermillion",
      "rose",
    ]) {
      await page.evaluate((value) => {
        document.documentElement.dataset.palette = value;
      }, palette);
      const ratios = await card.evaluate((element) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        const context = canvas.getContext("2d")!;
        const luminance = (color: string) => {
          context.fillStyle = color;
          context.fillRect(0, 0, 1, 1);
          const rgb = context.getImageData(0, 0, 1, 1).data;
          const linear = Array.from(rgb)
            .slice(0, 3)
            .map((v) => v / 255)
            .map((v) =>
              v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
            );
          return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
        };
        const background = luminance(getComputedStyle(element).backgroundColor);
        return Array.from(element.querySelectorAll("p")).map((text) => {
          const foreground = luminance(getComputedStyle(text).color);
          return (
            (Math.max(background, foreground) + 0.05) /
            (Math.min(background, foreground) + 0.05)
          );
        });
      });
      for (const ratio of ratios)
        expect(ratio, `${theme} ${palette}`).toBeGreaterThanOrEqual(4.5);
    }
  });
}

for (const height of [700, 900, 1200]) {
  test(`a rail preview follows the row after a low row, never clipped, at ${height}px tall`, async ({
    page,
    isMobile,
  }) => {
    test.skip(
      isMobile,
      "The rail needs a wide gutter; phones fall back to a floating card."
    );
    await page.setViewportSize({ width: 1440, height });
    await page.goto("/posts");
    const rows = page.locator(
      "main a.post-preview-link[data-preview-context='row']"
    );
    const tooltip = page.getByRole("tooltip");
    const viewport = page.viewportSize()!;

    // The lowest row that is fully on screen, so the card has to be clamped.
    const visible = await rows.evaluateAll((links, bottom) => {
      return links.map((link) => {
        const rect = link.getBoundingClientRect();
        return rect.top >= 0 && rect.bottom <= bottom;
      });
    }, viewport.height);
    const low = visible.lastIndexOf(true);
    expect(low, "at least one archive row is fully on screen").toBeGreaterThan(
      1
    );
    const middle = Math.floor(low / 2);

    const hoverAndCheck = async (index: number) => {
      const row = rows.nth(index);
      const box = (await row.boundingBox())!;
      await page.mouse.move(box.x + 16, box.y + box.height / 2, { steps: 4 });
      const title = (await row.locator("span").first().textContent()) ?? "";
      await expect(tooltip.locator("p").first()).toHaveText(title.trim());
      await expect(tooltip).toHaveAttribute("data-layout", "rail");
      // Settled means the card stops gliding and sits next to its row.
      await expect
        .poll(async () => {
          const card = (await tooltip.boundingBox())!;
          const inView =
            card.y >= 0 && card.y + card.height <= viewport.height + 0.5;
          const touchesRow =
            card.y <= box.y + 1 &&
            card.y + card.height >= box.y + box.height - 1;
          const startsAtRow = Math.abs(card.y - box.y) <= 1;
          const roomBelow = box.y + card.height + 8 <= viewport.height;
          return inView && touchesRow && (roomBelow ? startsAtRow : true);
        })
        .toBe(true);
    };

    await hoverAndCheck(low);
    await hoverAndCheck(middle);
    await hoverAndCheck(low);

    await page.mouse.move(viewport.width / 2, 4, { steps: 6 });
    await expect(tooltip).toHaveCount(0);
  });
}
