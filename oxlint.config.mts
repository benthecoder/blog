import { defineConfig } from "oxlint";
import { withBaseline } from "outtrue";
import baseline from "./lint/design-system-baseline.json" with { type: "json" };
import landminesBaseline from "./lint/landmines-baseline.json" with { type: "json" };
import recommendedLandmines from "@interfere/landmines/configs/recommended.json" with { type: "json" };

/**
 * Design-system rules from outtrue (https://jakub.kr/outtrue). Only the ones
 * that fit a personal site with a small components/ui folder are on. The
 * rules that assume a full primitive library (index-in-sync,
 * complete-composition, closed-variants, no-boolean-variants,
 * primitive-naming, no-duplicate-primitives, wrapped-libraries,
 * no-deprecated, classname-passthrough, no-reach-in-selectors,
 * layout-only-classname) stay off, and so does known-tokens: it only knows
 * numbered steps, and paper/ink/chalk are named.
 *
 * Existing design-system violations live in lint/design-system-baseline.json.
 * Landmines (https://github.com/interfere-inc/landmines) recommended rules
 * — correctness and suspicious — are on as well; restriction and pedantic
 * stay off (they ban comments and a scripts/ folder). Existing landmines
 * hits live in lint/landmines-baseline.json. A file that goes over its
 * count fails, and so does one under it, so both files only shrink.
 * Rewrite them with `pnpm lint:baseline` after fixing some.
 */
const designSystem = {
  // tokens and palette
  "outtrue/semantic-tokens-only": "error",
  "outtrue/no-theme-overrides": "error",
  // raw values
  "outtrue/no-raw-values": ["error", { functions: ["cx"] }],
  "outtrue/no-inline-style": "error",
  "outtrue/no-important": "error",
  // class hygiene
  "outtrue/no-template-classname": ["error", { compose: "cx" }],
  "outtrue/prefer-shorthand": "error",
  // icons and buttons
  "outtrue/icon-button-label": [
    "error",
    { components: ["Button", "ButtonLink", "IconButton"] },
  ],
  "outtrue/no-rebuilt-primitives": [
    "error",
    { elements: { button: "Button, IconButton or Chip" } },
  ],
  // import layering
  "outtrue/one-way-imports": [
    "error",
    { layers: ["components/ui", "components", "app"] },
  ],
  "outtrue/no-cross-surface-imports": [
    "error",
    { surfaces: ["components"], shared: ["hooks"] },
  ],
  // typography and motion
  "outtrue/text-wrap": "error",
  "outtrue/smart-punctuation": "error",
  "outtrue/tabular-numbers": "error",
  "outtrue/reduced-motion-guard": "error",
} as const;

/** Rules in the recommended set that accept a per-file `allow` count. */
const LANDMINES_ALLOW = new Set([
  "no-cold-import-in-test",
  "no-cold-start-in-test",
  "no-conditional-expect",
  "no-fixed-sleep",
  "no-flake-masking",
  "no-imported-mutation",
  "no-parameter-branch",
  "no-shared-signal",
  "no-silent-catch",
  "no-styling-class-assertion",
  "no-unsignaled-poll",
  "strict-msw",
]);

/**
 * Apply landmines allow lists, and turn no-test-doubles off on already
 * baselined files (that rule has no allow option). Counts for it are
 * ratcheted by scripts/checkLandmines.ts.
 */
function withLandminesBaseline(
  config: { rules: Record<string, unknown>; overrides?: unknown[] },
  counts: Record<string, Record<string, number>>
) {
  const rules = { ...config.rules };
  for (const [rule, files] of Object.entries(counts)) {
    if (!LANDMINES_ALLOW.has(rule)) continue;
    const name = `landmines/${rule}`;
    const entry = rules[name];
    const [severity, options] = Array.isArray(entry) ? entry : [entry];
    if (severity !== undefined && severity !== "off") {
      rules[name] = [severity, { ...(options as object), allow: files }];
    }
  }
  const doubles = counts["no-test-doubles"];
  const overrides = [...(config.overrides ?? [])];
  if (doubles && Object.keys(doubles).length > 0) {
    overrides.push({
      files: Object.keys(doubles),
      rules: { "landmines/no-test-doubles": "off" },
    });
  }
  return { ...config, rules, overrides };
}

export default defineConfig(
  withLandminesBaseline(
    withBaseline(
      {
        plugins: [
          "typescript",
          "unicorn",
          "oxc",
          "react",
          "nextjs",
          "jsx-a11y",
          "import",
          "promise",
        ],
        categories: { correctness: "error" },
        options: { typeAware: true },
        rules: {
          "react/rules-of-hooks": "error",
          "react/exhaustive-deps": "warn",
          "react/set-state-in-effect": "warn",
          "react/refs": "warn",
          "react/purity": "warn",
          "react/immutability": "warn",
          "react/unsupported-syntax": "warn",
          "react/display-name": "error",
          "react/jsx-no-comment-textnodes": "error",
          "react/no-unescaped-entities": "error",
          "react/require-render-return": "error",

          "no-unused-vars": [
            "error",
            { ignoreRestSiblings: true, argsIgnorePattern: "^_" },
          ],
          "no-var": "error",
          "no-empty": ["error", { allowEmptyCatch: false }],
          "prefer-const": "error",
          "prefer-rest-params": "error",
          "prefer-spread": "error",
          "no-array-constructor": "error",

          "typescript/ban-ts-comment": "error",
          "typescript/no-empty-object-type": "error",
          "typescript/no-explicit-any": "error",
          "typescript/no-namespace": "error",
          "typescript/no-require-imports": "error",
          "typescript/no-unnecessary-type-constraint": "error",
          "typescript/no-unsafe-function-type": "error",

          "typescript/no-floating-promises": "error",
          "typescript/no-base-to-string": "error",
          "typescript/restrict-template-expressions": "error",
          "typescript/unbound-method": "error",
          "typescript/require-array-sort-compare": "error",
          "typescript/no-meaningless-void-operator": "error",

          "import/no-anonymous-default-export": "error",
          "no-restricted-imports": [
            "error",
            {
              paths: [
                {
                  name: "gray-matter",
                  message:
                    "Use utils/content/markdown.ts (readMarkdownFile / scanMarkdownDir) instead of gray-matter.",
                },
                {
                  name: "@/utils/content/frontmatter",
                  importNames: ["parseFrontmatter", "stringifyFrontmatter"],
                  message:
                    "Read/write markdown through utils/content/markdown.ts (readMarkdownFile / scanMarkdownDir) instead of parsing frontmatter directly.",
                },
              ],
            },
          ],

          "jsx-a11y/click-events-have-key-events": "off",
          "jsx-a11y/no-static-element-interactions": "off",
          "jsx-a11y/no-noninteractive-element-interactions": "off",
          "jsx-a11y/prefer-tag-over-role": "off",
          "jsx-a11y/label-has-associated-control": "off",
          "jsx-a11y/no-autofocus": "off",
          "shadcn/no-raw-colors": "error",

          ...designSystem,
          ...(recommendedLandmines.rules as Record<string, "error">),
        },
        overrides: [
          {
            files: ["scripts/**", "utils/chunking/**"],
            rules: {
              "typescript/no-explicit-any": "warn",
              "typescript/no-require-imports": "off",
            },
          },
          {
            files: ["utils/content/**", "app/admin/edit/**"],
            rules: {
              "no-restricted-imports": "off",
            },
          },
        ],
        env: { builtin: true, browser: true, node: true },
        ignorePatterns: [
          ".next",
          ".claude",
          "node_modules",
          "public",
          "next-env.d.ts",
          "next-sitemap.config.js",
        ],
        jsPlugins: [
          "@shadcn/lint",
          { name: "outtrue", specifier: "outtrue" },
          { name: "landmines", specifier: "@interfere/landmines" },
        ],
        settings: {
          shadcn: {
            componentImports: ["^@/components/"],
            note: "Use role tokens from app/globals.css (text-primary, bg-surface, border-line).",
          },
          outtrue: {
            alias: { "@/": "" },
            primitives: "components/ui",
            functions: ["cx"],
          },
        },
      },
      baseline
    ),
    landminesBaseline
  )
);
