import { expect, test, type Page } from "@playwright/test";

async function waitForSearchShortcut(page: Page) {
  await expect(
    page.locator("dialog[aria-label='Search posts']")
  ).toHaveAttribute("data-search-ready", "");
}

const documents = [
  {
    post_slug: "ask",
    post_title: "Ask For What You Want",
    content: "Ask for resources, feedback, and lessons.",
    tags: ["communication"],
    published_date: "2024-01-10",
  },
  {
    post_slug: "codemate",
    post_title: "Codemate",
    content: "Ask thoughtful questions about code.",
    tags: ["programming"],
    published_date: "2024-01-01",
  },
];

test("search supports arrow keys, Escape, focus return and a fresh reopen", async ({
  page,
  browserName,
  isMobile,
}) => {
  await page.route("**/search-index.json", (route) =>
    route.fulfill({ json: documents })
  );
  await page.goto("/design");
  await waitForSearchShortcut(page);
  const trigger = page
    .getByRole("button", { name: "quiet", exact: true })
    .first();
  await trigger.focus();
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByRole("dialog", { name: "Search posts" });
  const input = dialog.getByRole("combobox");
  await expect(input).toBeFocused();
  await input.fill("ask");
  const options = dialog.getByRole("option");
  await expect(options).toHaveCount(2);
  await page.keyboard.press("ArrowDown");
  await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(input).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  // macOS WebKit's default Tab skips buttons; Option-Tab includes them.
  await page.keyboard.press(
    browserName === "webkit" && process.platform === "darwin"
      ? "Alt+Tab"
      : "Tab"
  );
  const next = isMobile
    ? dialog.getByRole("button", { name: "close" })
    : dialog.locator("summary");
  await expect(next).toBeFocused();
  await expect(next).toHaveCSS("outline-style", "solid");
  if (isMobile) await page.keyboard.press("Enter");
  else await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test("search announces loading, recovers from failure and explains empty results", async ({
  page,
  isMobile,
}) => {
  let release: () => void = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route("**/search-index.json", async (route) => {
    if (++requests === 1) {
      await pending;
      await route.fulfill({ status: 503, body: "Unavailable" });
    } else await route.fulfill({ json: documents });
  });
  await page.goto("/design");
  await waitForSearchShortcut(page);
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByRole("dialog", { name: "Search posts" });
  const input = dialog.getByRole("combobox");
  await expect(dialog).toBeVisible();
  await expect(input).toBeFocused();
  await input.fill("ask");
  await expect(dialog.getByRole("status")).toHaveText("loading search…");
  release();
  await expect(dialog.getByRole("alert")).toContainText("Search unavailable");
  await dialog.getByRole("button", { name: "try again" }).click();
  await expect(dialog.getByRole("option")).toHaveCount(2);
  await input.fill("no-such-article-xyz".repeat(20));
  await expect(dialog.getByRole("status")).toHaveText("0 results");
  await expect(
    dialog.getByText("no posts found", { exact: false })
  ).toBeVisible();
  await dialog.locator("summary").click();
  const targets = await dialog
    .locator("button:visible, summary:visible")
    .evaluateAll((controls) =>
      controls.map((control) => {
        const rect = control.getBoundingClientRect();
        return {
          name: control.getAttribute("aria-label") ?? control.textContent,
          width: rect.width,
          height: rect.height,
        };
      })
    );
  for (const target of targets) {
    expect(
      target.width,
      target.name ?? "search control"
    ).toBeGreaterThanOrEqual(isMobile ? 44 : 24);
    expect(
      target.height,
      target.name ?? "search control"
    ).toBeGreaterThanOrEqual(isMobile ? 44 : 24);
  }
  await dialog.locator("summary").click();
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      )
    )
    .toBeLessThanOrEqual(1);
  await input.fill("");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
});

test("photo viewer supports keyboard stepping, focus containment and browser Back", async ({
  page,
}) => {
  await page.goto("/design");
  const trigger = page.getByRole("button", { name: "Open photo:" }).first();
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Photo viewer" });
  const close = dialog.getByRole("button", { name: "Close photo" });
  await expect(close).toBeFocused();
  await expect(
    dialog.getByRole("button", { name: "Previous photo" })
  ).toBeDisabled();
  await page.keyboard.press("Shift+Tab");
  // Native dialogs may send reverse-Tab to browser chrome (body), but
  // must never send focus to an inert background control.
  expect(
    await dialog.evaluate(
      (element) =>
        element.contains(document.activeElement) ||
        document.activeElement === document.body
    )
  ).toBe(true);
  await trigger.focus();
  await expect(trigger).not.toBeFocused();
  await close.focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    dialog.getByRole("button", { name: "Next photo" })
  ).toBeDisabled();
  await page.keyboard.press("ArrowLeft");
  await expect(
    dialog.getByRole("button", { name: "Previous photo" })
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await expect(page).toHaveURL(/\/design$/);
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await page.goBack();
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  // Frames with a blur placeholder must show from the server HTML. Gating
  // them on hydration left the contact sheet blank for seconds on phones.
  test("contact sheet frames are visible before hydration", async ({
    page,
  }) => {
    await page.goto("/design");
    const frame = page.locator(".photo-site .ph-frame img").first();
    await expect(frame).toBeAttached();
    expect(
      await frame.evaluate((img) => Number(getComputedStyle(img).opacity))
    ).toBeGreaterThan(0);
  });
});

test("photo swipe has equivalent button controls", async ({ page }) => {
  await page.goto("/design");
  await page.getByRole("button", { name: "Open photo:" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Photo viewer" });
  const image = dialog.locator(".ph-lightbox-image");
  await image.dispatchEvent("pointerdown", {
    pointerId: 1,
    pointerType: "touch",
    clientX: 250,
    clientY: 200,
  });
  await image.dispatchEvent("pointerup", {
    pointerId: 1,
    pointerType: "touch",
    clientX: 60,
    clientY: 200,
  });
  await expect(
    dialog.getByRole("button", { name: "Next photo" })
  ).toBeDisabled();
  await dialog.getByRole("button", { name: "Previous photo" }).click();
  await expect(
    dialog.getByRole("button", { name: "Previous photo" })
  ).toBeDisabled();
});

test("shared controls meet the 44px target in a landscape phone viewport", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "landscape squeeze is a phone layout");
  await page.goto("/design");
  await page.setViewportSize({ width: 844, height: 390 });
  // Closed dialogs stay mounted so they can fade out; they are not targets.
  const controls = page
    .locator("[data-ui]:not(:disabled)")
    .filter({ visible: true });
  const touchSizes = await controls.evaluateAll((elements) =>
    elements.map((element) => {
      const { width, height } = element.getBoundingClientRect();
      return { width, height };
    })
  );
  for (const size of touchSizes) {
    expect(size.width).toBeGreaterThanOrEqual(44);
    expect(size.height).toBeGreaterThanOrEqual(44);
  }
});

test("shared controls meet target sizes in every theme without overlapping", async ({
  page,
  isMobile,
}) => {
  await page.goto("/design");
  // Closed dialogs stay mounted so they can fade out; they are not targets.
  const controls = page
    .locator("[data-ui]:not(:disabled)")
    .filter({ visible: true });
  const sizes = await controls.evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        width: rect.width,
        height: rect.height,
        label: element.textContent,
      };
    })
  );
  for (const size of sizes) {
    expect(size.width, size.label ?? "control width").toBeGreaterThanOrEqual(
      isMobile ? 44 : 24
    );
    expect(size.height, size.label ?? "control height").toBeGreaterThanOrEqual(
      isMobile ? 44 : 24
    );
  }
  const overlaps = await controls.evaluateAll((elements) =>
    elements.flatMap((element, index) => {
      const a = element.getBoundingClientRect();
      return elements
        .slice(index + 1)
        .filter((other) => {
          const b = other.getBoundingClientRect();
          return (
            a.left < b.right &&
            a.right > b.left &&
            a.top < b.bottom &&
            a.bottom > b.top
          );
        })
        .map((other) => [element.textContent, other.textContent]);
    })
  );
  expect(overlaps).toEqual([]);
});

test("archive filters take taps beyond their text without moving it", async ({
  page,
}) => {
  await page.goto("/posts");
  const filters = page.locator("button[aria-pressed]");
  await expect(filters.first()).toBeVisible();
  // The labels stay text-sized so the row keeps its rhythm; an ::after
  // extends each tap target to at least 24px tall.
  const misses = await filters.evaluateAll((elements) =>
    elements.flatMap((element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      const x = (left + right) / 2;
      const y = (top + bottom) / 2;
      return [y - 12, y + 12]
        .filter(
          (probe) => !element.contains(document.elementFromPoint(x, probe))
        )
        .map((probe) => `${element.textContent} at y=${Math.round(probe)}`);
    })
  );
  expect(misses).toEqual([]);
});

test.describe("photo contact sheet closing", () => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAABQAAAAUCAIAAAAC64paAAAAHUlEQVR4nGOsSAlgIBcwka1zVPOo5lHNo5qpohkA998BVJU3DLIAAAAASUVORK5CYII=",
    "base64"
  );

  test("closes and restores focus when the photo has no pixels", async ({
    page,
  }) => {
    await page.route("**/_next/image**", (route) =>
      route.fulfill({ status: 404, body: "missing" })
    );
    await page.goto("/design");
    const trigger = page.getByRole("button", { name: "Open photo:" }).first();
    const dialog = page.getByRole("dialog", { name: "Photo viewer" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const close = dialog.getByRole("button", { name: "Close photo" });
    await expect(close).toBeFocused();

    // WebKit can leave a viewer open when it closes through a transition
    // without a picture. Closing an unavailable photo must not depend on one.
    await page.evaluate(() => {
      document.startViewTransition = (() => {
        const never = new Promise<void>(() => {});
        return {
          ready: never,
          updateCallbackDone: never,
          finished: never,
          skipTransition() {},
          types: new Set(),
        };
      }) as typeof document.startViewTransition;
    });

    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
    await expect(page).toHaveURL(/\/design$/);
    await expect(page.locator("html")).not.toHaveClass(/ph-lifting/);
  });

  test("keeps the closing lift for a loaded photo", async ({ page }) => {
    await page.route("**/_next/image**", (route) =>
      route.fulfill({ status: 200, contentType: "image/png", body: png })
    );
    await page.addInitScript(() => {
      const state = window as typeof window & { photoTransitions: number };
      state.photoTransitions = 0;
      if (!document.startViewTransition) return;
      const start = document.startViewTransition.bind(document);
      document.startViewTransition = ((...args: Parameters<typeof start>) => {
        state.photoTransitions += 1;
        return start(...args);
      }) as typeof document.startViewTransition;
    });
    await page.goto("/design");
    const trigger = page.getByRole("button", { name: "Open photo:" }).first();
    await expect
      .poll(() =>
        trigger
          .locator("img")
          .evaluate((img: HTMLImageElement) => img.naturalWidth)
      )
      .toBeGreaterThan(0);
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Photo viewer" });
    await expect(
      dialog.getByRole("button", { name: "Close photo" })
    ).toBeFocused();
    await expect(page.locator("html")).not.toHaveClass(/ph-lifting/);

    const count = () =>
      page.evaluate(
        () =>
          (window as typeof window & { photoTransitions: number })
            .photoTransitions
      );
    const before = await count();
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
    expect(await count()).toBe(before + 1);
    await expect(page.locator("html")).not.toHaveClass(/ph-lifting/);
    await expect(page.locator(".ph-lift-standin")).toHaveCount(0);
  });
});
