import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { trimMargins } from "./trimMargins";

const PAPER = { r: 243, g: 236, b: 220 };
const WHITE = { r: 255, g: 255, b: 255 };

type Colour = { r: number; g: number; b: number };

/** A 370x410 line drawing placed at (150,170) on a 700x900 ground. */
async function scan(ground: string, bed?: string): Promise<Buffer> {
  const sheet = bed
    ? `<rect width="100%" height="100%" fill="${bed}"/>
       <rect x="40" y="30" width="560" height="760" fill="${ground}"/>`
    : `<rect width="100%" height="100%" fill="${ground}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="900">
    ${sheet}
    <g stroke="#222222" stroke-width="6" fill="none">
      <line x1="150" y1="170" x2="520" y2="170"/>
      <rect x="170" y="330" width="300" height="250"/>
    </g></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function svgImage(svg: string): Promise<Buffer> {
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function pixels(image: Buffer) {
  const { data, info } = await sharp(image)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    width: info.width,
    height: info.height,
    at: (x: number, y: number) => {
      const offset = (y * info.width + x) * 4;
      return {
        r: data[offset]!,
        g: data[offset + 1]!,
        b: data[offset + 2]!,
        a: data[offset + 3]!,
      };
    },
    grey: (x: number, y: number) => data[(y * info.width + x) * 4]!,
  };
}

/** Margins between the image edge and the darkest marks. */
async function markMargins(image: Buffer) {
  const p = await pixels(image);
  let left = p.width;
  let right = -1;
  let top = p.height;
  let bottom = -1;
  for (let y = 0; y < p.height; y += 1) {
    for (let x = 0; x < p.width; x += 1) {
      if (p.grey(x, y) > 128 || p.at(x, y).a === 0) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  return {
    left,
    right: p.width - 1 - right,
    top,
    bottom: p.height - 1 - bottom,
  };
}

function expectColour(actual: Colour & { a: number }, expected: Colour): void {
  expect({ r: actual.r, g: actual.g, b: actual.b }).toEqual(expected);
  expect(actual.a).toBe(255);
}

describe("trimMargins", () => {
  it("evens out blank paper margins around a sketch", async () => {
    const output = await trimMargins(await scan("#f3ecdc"));
    const margins = await markMargins(output);
    expect(margins.left).toBe(margins.right);
    expect(margins.top).toBe(margins.bottom);
    expect(margins.left).toBeGreaterThan(0);
    const p = await pixels(output);
    expectColour(p.at(0, 0), PAPER);
  });

  it("removes a dark scanner bed and margins in the paper colour", async () => {
    const output = await trimMargins(await scan("#f3ecdc", "#2a2a2a"));
    const p = await pixels(output);
    expectColour(p.at(0, 0), PAPER);
    expectColour(p.at(p.width - 1, p.height - 1), PAPER);
    const margins = await markMargins(output);
    expect(margins.left).toBe(margins.right);
    expect(margins.top).toBe(margins.bottom);
    // Bed (40, 30) plus the sheet's own uneven margins are gone.
    expect(p.width).toBeLessThan(560);
    expect(p.height).toBeLessThan(760);
  });

  it("keeps a white margin around a filled dark shape", async () => {
    const filled = await svgImage(
      `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500">
        <rect width="100%" height="100%" fill="#ffffff"/>
        <rect x="150" y="40" width="200" height="300" fill="#000000"/></svg>`
    );
    const p = await pixels(await trimMargins(filled));
    expectColour(p.at(0, 0), WHITE);
    expectColour(p.at(p.width - 1, p.height - 1), WHITE);
  });

  it("keeps a transparent margin around a transparent sketch", async () => {
    const shape = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="120"><rect x="3" y="3" width="94" height="114" fill="none" stroke="#333333" stroke-width="5"/></svg>`
    );
    const transparent = await sharp({
      create: {
        width: 200,
        height: 200,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([{ input: shape, left: 60, top: 20 }])
      .png()
      .toBuffer();
    const p = await pixels(await trimMargins(transparent));
    expect(p.at(0, 0).a).toBe(0);
    expect(p.width).toBeLessThan(200);
  });

  it("leaves a flat image alone apart from the even margin", async () => {
    const flat = await sharp({
      create: { width: 50, height: 40, channels: 3, background: "#ffffff" },
    })
      .png()
      .toBuffer();
    const p = await pixels(await trimMargins(flat));
    expect(p.width).toBe(54);
    expect(p.height).toBe(44);
    expectColour(p.at(0, 0), WHITE);
  });

  it("does not modify the input buffer", async () => {
    const input = await scan("#f3ecdc", "#2a2a2a");
    const copy = Buffer.from(input);
    await trimMargins(input);
    expect(input.equals(copy)).toBe(true);
  });
});
