import { expect, test, type Page } from "@playwright/test";

type InputLog = Window & { __pressedKeys?: string[] };

// Key scrolls are animated and land a few frames after the key press, so
// "the page did not move" only means something once scrolling has settled.
// A scroll counts as settled when its position holds for several frames in a
// row after the key press has reached the page.
async function settledScrollY(page: Page, delivered: string) {
  await page.waitForFunction(
    (kind) => (window as InputLog).__pressedKeys?.includes(kind) ?? false,
    delivered
  );
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let last = window.scrollY;
        let stableFrames = 0;
        const tick = () => {
          if (window.scrollY === last) stableFrames++;
          else {
            stableFrames = 0;
            last = window.scrollY;
          }
          if (stableFrames >= 10) resolve(window.scrollY);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      })
  );
}

async function recordPressedKeys(page: Page) {
  await page.evaluate(() => {
    (window as InputLog).__pressedKeys = [];
    addEventListener(
      "keydown",
      (event) => (window as InputLog).__pressedKeys!.push(event.key),
      { passive: true }
    );
  });
}

type DialogCase = {
  name: string;
  route: string;
  open: (page: Page) => Promise<void>;
  dialog: (page: Page) => ReturnType<Page["locator"]>;
  /**
   * A key that would scroll the page from where opening the dialog leaves it.
   * The photos lightbox sits near the bottom of /design and opening it
   * scrolls it into view, so only PageUp has anywhere to go there.
   */
  scrollKey: "PageDown" | "PageUp";
};

const cases: DialogCase[] = [
  {
    name: "search",
    route: "/posts/150225",
    open: async (page) => {
      await expect(
        page.locator("dialog[aria-label='Search posts']")
      ).toHaveAttribute("data-search-ready", "");
      await page.keyboard.press("ControlOrMeta+k");
    },
    dialog: (page) => page.getByRole("dialog", { name: "Search posts" }),
    scrollKey: "PageDown",
  },
  {
    name: "post image viewer",
    route: "/posts/150225",
    open: async (page) => {
      const trigger = page
        .getByRole("button", { name: /^Expand image:/ })
        .first();
      await trigger.focus();
      await page.keyboard.press("Enter");
    },
    dialog: (page) => page.locator("dialog[open]"),
    scrollKey: "PageDown",
  },
  {
    name: "sketch viewer",
    route: "/sketch",
    open: async (page) => {
      const trigger = page.locator("button:has(img)").first();
      await trigger.focus();
      await page.keyboard.press("Enter");
    },
    dialog: (page) => page.locator("dialog[open]"),
    scrollKey: "PageDown",
  },
  {
    name: "photos lightbox",
    route: "/design",
    open: async (page) => {
      const trigger = page
        .getByRole("button", { name: /^Open photo:/ })
        .first();
      await trigger.focus();
      await page.keyboard.press("Enter");
    },
    dialog: (page) => page.getByRole("dialog", { name: "Photo viewer" }),
    scrollKey: "PageUp",
  },
];

for (const dialogCase of cases) {
  test(`the page behind the ${dialogCase.name} stays put and keeps its place after it closes`, async ({
    page,
  }) => {
    await page.goto(dialogCase.route);
    const dialog = dialogCase.dialog(page);
    await expect(dialog).toBeHidden();
    await recordPressedKeys(page);

    await page.evaluate(() => window.scrollTo(0, 0));
    await dialogCase.open(page);
    await expect(dialog).toBeVisible();
    // Read the position once the dialog is open: opening can scroll the
    // trigger into view first (the photos lightbox sits far down /design).
    const opened = await page.evaluate(() => window.scrollY);

    const key = dialogCase.scrollKey;
    await page.evaluate(() => ((window as InputLog).__pressedKeys = []));
    await page.keyboard.press(key);
    expect(await settledScrollY(page, key), key).toBe(opened);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(await page.evaluate(() => window.scrollY)).toBe(opened);
  });
}
