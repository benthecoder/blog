import sharp from "sharp";

/** Largest per-channel difference still read as the same flat colour. */
const COLOUR_TOLERANCE = 24;
/** Share of border pixels that must match the corner for a flat surround. */
const FLAT_BORDER_SHARE = 0.9;
/** Even margin added back, as a share of the content's shorter side. */
const MARGIN_SHARE = 0.05;
const CHANNELS = 4;

type Rgba = readonly [number, number, number, number];

type Pixels = {
  data: Buffer;
  width: number;
  height: number;
};

function pixelAt(pixels: Pixels, x: number, y: number): Rgba {
  const offset = (y * pixels.width + x) * CHANNELS;
  return [
    pixels.data[offset]!,
    pixels.data[offset + 1]!,
    pixels.data[offset + 2]!,
    pixels.data[offset + 3]!,
  ];
}

function sameColour(a: Rgba, b: Rgba): boolean {
  for (let channel = 0; channel < CHANNELS; channel += 1) {
    if (Math.abs(a[channel]! - b[channel]!) > COLOUR_TOLERANCE) return false;
  }
  return true;
}

function luminance([r, g, b]: Rgba): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

async function decode(image: Buffer): Promise<Pixels> {
  const { data, info } = await sharp(image)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** Share of the outermost pixels that match `colour`. */
function borderShare(pixels: Pixels, colour: Rgba): number {
  let matched = 0;
  let total = 0;
  const count = (x: number, y: number) => {
    total += 1;
    if (sameColour(pixelAt(pixels, x, y), colour)) matched += 1;
  };
  for (let x = 0; x < pixels.width; x += 1) {
    count(x, 0);
    count(x, pixels.height - 1);
  }
  for (let y = 1; y < pixels.height - 1; y += 1) {
    count(0, y);
    count(pixels.width - 1, y);
  }
  return matched / total;
}

/** Share of all pixels that match `colour`. */
function areaShare(pixels: Pixels, colour: Rgba): number {
  let matched = 0;
  for (let y = 0; y < pixels.height; y += 1) {
    for (let x = 0; x < pixels.width; x += 1) {
      if (sameColour(pixelAt(pixels, x, y), colour)) matched += 1;
    }
  }
  return matched / (pixels.width * pixels.height);
}

async function trimBorder(image: Buffer): Promise<Buffer> {
  try {
    return await sharp(image).trim({ threshold: COLOUR_TOLERANCE }).toBuffer();
  } catch {
    // sharp refuses to trim an image that is one flat colour; keep it.
    return image;
  }
}

/**
 * Cut away a flat scanner surround and uneven blank margins, then add back
 * an even margin in the paper colour. Content pixels are not resampled.
 * Only straight, axis-aligned borders are handled; a tilted page stays tilted.
 */
export async function trimMargins(image: Buffer): Promise<Buffer> {
  const sourceCorner = pixelAt(await decode(image), 0, 0);

  let content = await trimBorder(image);
  let pixels = await decode(content);
  const corner = pixelAt(pixels, 0, 0);
  let paper = sourceCorner;

  // A page lying on a scanner bed of another colour trims to the sheet, which
  // still carries its own uneven blank margins. The sheet shows as a flat
  // border in a new colour that also covers most of the area.
  // Ink is darker than its paper, so a filled dark shape on a light ground
  // is a mark, not a sheet: only a lighter surround counts as a scanner bed.
  const sheet =
    !sameColour(corner, sourceCorner) &&
    luminance(corner) > luminance(sourceCorner) &&
    borderShare(pixels, corner) >= FLAT_BORDER_SHARE &&
    areaShare(pixels, corner) >= FLAT_BORDER_SHARE;
  if (sheet) {
    paper = corner;
    content = await trimBorder(content);
    pixels = await decode(content);
  } else if (sameColour(corner, sourceCorner)) {
    paper = corner;
  }

  const background =
    paper[3] === 0
      ? { r: 0, g: 0, b: 0, alpha: 0 }
      : { r: paper[0], g: paper[1], b: paper[2], alpha: 1 };
  const margin = Math.max(
    1,
    Math.round(Math.min(pixels.width, pixels.height) * MARGIN_SHARE)
  );

  return sharp(content)
    .extend({
      top: margin,
      bottom: margin,
      left: margin,
      right: margin,
      background,
    })
    .png()
    .toBuffer();
}
