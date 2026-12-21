import { describe, expect, it } from "vitest";
import { collectDeclaredTokens, countByRule, lintDesign } from "./designLint";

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

describe("unknown-token", () => {
  const declared = collectDeclaredTokens([
    {
      file: "app/globals.css",
      source: [
        ":root { --role-accent: #3f6d99; --color-paper: #fbfaf5; }",
        "/* --commented-out: red; */",
        "",
      ].join("\n"),
    },
    {
      file: "app/photos/photos.css",
      source: ".photo-site { --ph-line: #333; }\n",
    },
    {
      file: "components/visualizations/Heatmap.tsx",
      source: '<div className="[--hm-cell:9px]" style={{ "--hm-n": 3 }} />\n',
    },
    {
      file: "app/layout.tsx",
      source: 'const font = Averia({ variable: "--font-averia" });\n',
    },
    {
      file: "components/posts/PostLinkPreview.tsx",
      source: 'tooltip.style.setProperty("--post-preview-height", "1px");\n',
    },
  ]);

  const lint = (file: string, source: string) =>
    lintDesign([{ file, source }], {
      declaredTokens: declared,
      ...(file.endsWith(".css") ? { only: ["unknown-token"] } : {}),
    });

  it("collects declarations from CSS, inline styles, arbitrary properties, next/font, and setProperty", () => {
    expect([...declared].sort()).toEqual([
      "--color-paper",
      "--font-averia",
      "--hm-cell",
      "--hm-n",
      "--ph-line",
      "--post-preview-height",
      "--role-accent",
    ]);
  });

  it("flags a misspelled token in CSS, with its line and column", () => {
    const findings = lint(
      "app/globals.css",
      ":root {\n  color: var(--role-acccent);\n}\n"
    );
    expect(findings).toEqual([
      {
        file: "app/globals.css",
        line: 2,
        column: 14,
        rule: "unknown-token",
        match: "--role-acccent",
        hint: "no stylesheet, inline style, or next/font declaration defines this custom property",
      },
    ]);
  });

  it("flags unknown tokens inside color-mix(), gradients, fallbacks, and arbitrary classes", () => {
    const findings = lint(
      "components/Card.tsx",
      [
        'const a = "bg-[color-mix(in_oklab,var(--role-acent)_20%,transparent)]";',
        'const b = "bg-[linear-gradient(var(--color-paper),var(--color-papr))]";',
        'const c = { color: "var(--missing, var(--role-accent))" };',
        "",
      ].join("\n")
    );
    expect(findings.map((f) => [f.line, f.match])).toEqual([
      [1, "--role-acent"],
      [2, "--color-papr"],
      [3, "--missing"],
    ]);
  });

  it("accepts declared tokens, locally scoped ones, and external Tailwind and Shiki ones", () => {
    const findings = lint(
      "components/visualizations/Heatmap.tsx",
      [
        'const a = "w-[var(--hm-cell)] h-[var(--hm-n)]";',
        'const b = "font-(family-name:--font-averia)";',
        'const c = { fontFamily: "var(--font-averia, serif)", x: "var(--tw-shadow-color)", y: "var(--shiki-dark)" };',
        'const d = "text-[color:var(--role-accent)] border-[var(--ph-line)] h-[var(--post-preview-height)]";',
        "",
      ].join("\n")
    );
    expect(findings.filter((f) => f.rule === "unknown-token")).toEqual([]);
  });

  it("ignores var() in comments", () => {
    const findings = lint(
      "app/globals.css",
      "/* was var(--old-token) */\n.a { color: var(--role-accent); } /* var(--gone) */\n"
    );
    expect(findings).toEqual([]);
  });

  it("does not flag raw colors in stylesheets when only unknown-token runs", () => {
    const findings = lint("app/globals.css", ":root { --x: #fff; }\n");
    expect(findings).toEqual([]);
  });

  it("stays off when no declared tokens are given", () => {
    const findings = lintDesign([
      { file: "app/page.tsx", source: 'const a = "var(--nope)";\n' },
    ]);
    expect(findings).toEqual([]);
  });

  it("respects an allow entry for an unknown token", () => {
    const findings = lintDesign(
      [{ file: "app/page.tsx", source: 'const a = "var(--runtime-set)";\n' }],
      {
        declaredTokens: declared,
        allow: [
          {
            file: "app/page.tsx",
            match: "--runtime-set",
            reason: "set by a library",
          },
        ],
      }
    );
    expect(findings).toEqual([]);
  });
});
