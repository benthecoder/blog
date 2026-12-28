import { expect, test, type Page } from "@playwright/test";

// Counts pixels the graph has painted. The canvas is transparent where
// nothing is drawn, so a blank map reads as zero.
async function paintedPixels(page: Page): Promise<number> {
  return page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
    const data = canvas
      .getContext("2d")!
      .getImageData(0, 0, canvas.width, canvas.height).data;
    let painted = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) painted++;
    return painted;
  });
}

// Smallest painted count seen across a stretch of animation frames, so a
// map that flickers blank between frames fails too.
async function minPaintedOverFrames(page: Page, frames = 60): Promise<number> {
  return page
    .locator("canvas")
    .evaluate(async (canvas: HTMLCanvasElement, n) => {
      const ctx = canvas.getContext("2d")!;
      let min = Infinity;
      for (let i = 0; i < n; i++) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let painted = 0;
        for (let j = 3; j < data.length; j += 4) if (data[j] !== 0) painted++;
        min = Math.min(min, painted);
      }
      return min;
    }, frames);
}

async function canvasResizes(page: Page): Promise<number> {
  return page.evaluate(
    () => (window as unknown as { __canvasResizes: number }).__canvasResizes
  );
}

test("connections graph paints on load and stays painted through drag and zoom", async ({
  page,
}) => {
  // Setting canvas.width clears the bitmap, so count those resets.
  await page.addInitScript(() => {
    const state = window as unknown as { __canvasResizes: number };
    state.__canvasResizes = 0;
    const descriptor = Object.getOwnPropertyDescriptor(
      HTMLCanvasElement.prototype,
      "width"
    )!;
    Object.defineProperty(HTMLCanvasElement.prototype, "width", {
      get() {
        return descriptor.get!.call(this);
      },
      set(value: number) {
        state.__canvasResizes++;
        descriptor.set!.call(this, value);
      },
    });
  });

  await page.goto("/connections");
  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  await expect.poll(() => paintedPixels(page)).toBeGreaterThan(1000);

  // A re-render loop would keep resizing (and clearing) the canvas.
  const resizesAfterLoad = await canvasResizes(page);
  expect(await minPaintedOverFrames(page)).toBeGreaterThan(1000);
  expect(await canvasResizes(page)).toBe(resizesAfterLoad);

  const box = (await canvas.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let step = 1; step <= 8; step++) {
    await page.mouse.move(cx + step * 6, cy + step * 3);
    expect(await paintedPixels(page)).toBeGreaterThan(1000);
  }
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "show all" })).toBeVisible();
  expect(await minPaintedOverFrames(page)).toBeGreaterThan(1000);

  await page.getByRole("button", { name: "Zoom in" }).click();
  expect(await minPaintedOverFrames(page)).toBeGreaterThan(1000);
  await page.getByRole("button", { name: "Zoom out" }).click();
  expect(await minPaintedOverFrames(page)).toBeGreaterThan(1000);

  expect(await canvasResizes(page)).toBe(resizesAfterLoad);
});
