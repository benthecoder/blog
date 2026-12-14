import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PALETTES } from "@/app/providers";

const GLOBALS_CSS = fs.readFileSync(
  path.join(process.cwd(), "app", "globals.css"),
  "utf8"
);

function relativeLuminance(hex: string): number {
  const parts = hex.slice(1).match(/../g);
  if (!parts || parts.length !== 3)
    throw new Error(`Invalid hex color: ${hex}`);
  const [r, g, b] = parts.map((pair) => {
    const channel = parseInt(pair, 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrastRatio(foreground: string, background: string): number {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function extractColorVars(block: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const match of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)) {
    const name = match[1];
    const hex = match[2];
    if (name && hex) vars[name] = hex;
  }
  return vars;
}

describe("design tokens in app/globals.css", () => {
  const themeMatch = /@theme\s*\{([\s\S]*?)\n\}/.exec(GLOBALS_CSS);
  const themeVars = extractColorVars(themeMatch?.[1] ?? "");
  const paper = themeVars["color-paper"] ?? "";
  const night = themeVars["color-night"] ?? "";

  it("defines paper and night base surfaces", () => {
    expect(paper).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(night).toMatch(/^#[0-9a-fA-F]{6}$/);
  });

  it("keeps every palette >= 4.5:1 WCAG AA and strictly monotonic in both modes", () => {
    const blocks = new Map<string, Record<string, string>>();
    for (const match of GLOBALS_CSS.matchAll(
      /:root\[data-palette="(\w+)"\][\s\S]*?\{([\s\S]*?)\}/g
    )) {
      const name = match[1];
      const body = match[2];
      if (name && body) blocks.set(name, extractColorVars(body));
    }

    for (const palette of PALETTES) {
      const vars = blocks.get(palette);
      expect(vars, `missing palette block for ${palette}`).toBeDefined();
      if (!vars) continue;

      const lightTiers = [
        "color-ink-muted",
        "color-ink-soft",
        "color-ink",
        "color-ink-strong",
      ] as const;
      const lightRatios = lightTiers.map((tier) => {
        const hex = vars[tier];
        expect(hex, `${palette} missing ${tier}`).toBeDefined();
        const ratio = contrastRatio(hex!, paper);
        expect(
          ratio,
          `${palette} ${tier} (${hex}) on paper (${paper})`
        ).toBeGreaterThanOrEqual(4.5);
        return ratio;
      });
      for (let i = 1; i < lightRatios.length; i++) {
        expect(
          lightRatios[i]!,
          `${palette} light ramp must darken monotonically (${lightTiers[i - 1]} -> ${lightTiers[i]})`
        ).toBeGreaterThan(lightRatios[i - 1]!);
      }

      const darkTiers = [
        "color-chalk-muted",
        "color-chalk",
        "color-chalk-soft",
        "color-chalk-strong",
      ] as const;
      const darkRatios = darkTiers.map((tier) => {
        const hex = vars[tier];
        expect(hex, `${palette} missing ${tier}`).toBeDefined();
        const ratio = contrastRatio(hex!, night);
        expect(
          ratio,
          `${palette} ${tier} (${hex}) on night (${night})`
        ).toBeGreaterThanOrEqual(4.5);
        return ratio;
      });
      for (let i = 1; i < darkRatios.length; i++) {
        expect(
          darkRatios[i]!,
          `${palette} dark ramp must brighten monotonically (${darkTiers[i - 1]} -> ${darkTiers[i]})`
        ).toBeGreaterThan(darkRatios[i - 1]!);
      }
    }
  });

  it("keeps status roles >= 4.5:1 in both light and dark modes", () => {
    const lightStatus = extractColorVars(
      /:root\s*\{\s*--role-danger:[\s\S]*?\}/.exec(GLOBALS_CSS)?.[0] ?? ""
    );
    const darkStatus = extractColorVars(
      /\.dark\s*\{\s*--role-danger:[\s\S]*?\}/.exec(GLOBALS_CSS)?.[0] ?? ""
    );
    for (const role of ["role-danger", "role-success", "role-warning"]) {
      expect(lightStatus[role]).toBeDefined();
      expect(darkStatus[role]).toBeDefined();
      expect(contrastRatio(lightStatus[role]!, paper)).toBeGreaterThanOrEqual(
        4.5
      );
      expect(contrastRatio(darkStatus[role]!, night)).toBeGreaterThanOrEqual(
        4.5
      );
    }
  });
});
