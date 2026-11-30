import { describe, expect, it } from "vitest";
import { countByRule, lintDesign } from "./designLint";

describe("lintDesign", () => {
  it("flags a raw hex color and a Tailwind palette class", () => {
    const findings = lintDesign([
      {
        file: "app/page.tsx",
        source: 'export const accent = "#21201c";\nconst x = "bg-red-500";\n',
      },
    ]);
    expect(findings.map((f) => f.rule)).toEqual(["hex", "palette"]);
  });

  it("skips an allowed hex in the named file", () => {
    const findings = lintDesign(
      [
        {
          file: "app/colophon/page.tsx",
          source: 'const swatch = "#4d5f9e";\n',
        },
      ],
      {
        allow: [
          { file: "app/colophon/page.tsx", match: "#4d5f9e", reason: "swatch" },
        ],
      }
    );
    expect(findings).toEqual([]);
  });

  it("flags one-off px and rem values, not typographic or grid units", () => {
    const findings = lintDesign([
      {
        file: "app/page.tsx",
        source: [
          'const bad = "p-[13px] text-[10px] h-[22rem]";',
          'const ok = "p-3 max-w-[65ch] min-h-[50vh] grid-cols-[6rem_1fr] ease-[cubic-bezier(0.23,1,0.32,1)] scale-[0.97]";',
          "",
        ].join("\n"),
      },
    ]);
    expect(
      findings.filter((f) => f.rule === "one-off").map((f) => f.match)
    ).toEqual(["p-[13px]", "text-[10px]", "h-[22rem]"]);
    expect(findings.find((f) => f.match === "text-[10px]")?.hint).toMatch(
      /text-3xs/
    );
  });

  it("flags two solid buttons in one view, and allows a single one", () => {
    const two = lintDesign([
      {
        file: "app/page.tsx",
        source: [
          '<Button variant="solid">Save</Button>',
          '<ButtonLink variant="solid" href="/">Cancel</ButtonLink>',
          "",
        ].join("\n"),
      },
    ]);
    expect(two.map((f) => f.rule)).toEqual([
      "limit-per-view",
      "limit-per-view",
    ]);

    const one = lintDesign([
      {
        file: "app/page.tsx",
        source: '<Button variant="solid">Save</Button>\n',
      },
    ]);
    expect(one).toEqual([]);
  });

  it("allows multiple solid buttons on the design specimen page", () => {
    const findings = lintDesign([
      {
        file: "app/design/page.tsx",
        source: [
          '<Button variant="solid">solid</Button>',
          '<Button variant="solid" tone="danger">danger</Button>',
          "",
        ].join("\n"),
      },
    ]);
    expect(findings).toEqual([]);
  });

  it("counts findings by rule", () => {
    const findings = lintDesign([
      { file: "app/page.tsx", source: 'const x = "p-[13px] bg-red-500";\n' },
    ]);
    expect(countByRule(findings)).toEqual({ "one-off": 1, palette: 1 });
  });

  it("catches a class in a local object, which outtrue skips", () => {
    const findings = lintDesign([
      {
        file: "components/ui/Loader.tsx",
        source:
          'export function Loader() {\n  const sizes = { sm: "w-[6px] bg-chalk" };\n  return sizes;\n}\n',
      },
    ]);
    expect(findings.map((f) => f.rule)).toEqual(["one-off", "mode-token"]);
  });
});
