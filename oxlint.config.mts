import { defineConfig } from "oxlint";
import { withBaseline } from "outtrue";
import baseline from "./lint/design-system-baseline.json" with { type: "json" };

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
 * Existing violations live in lint/design-system-baseline.json. A file that
 * goes over its count fails, and so does one under it, so the file only
 * shrinks. Rewrite it with `pnpm lint:baseline` after fixing some.
 */
const designSystem = {
  // tokens and palette
  "design-system/semantic-tokens-only": "error",
  "design-system/no-theme-overrides": "error",
  // raw values
  "design-system/no-raw-values": ["error", { functions: ["cx"] }],
  "design-system/no-inline-style": "error",
  "design-system/no-important": "error",
  // class hygiene
  "design-system/no-template-classname": ["error", { compose: "cx" }],
  "design-system/prefer-shorthand": "error",
  // icons and buttons
  "design-system/icon-button-label": [
    "error",
    { components: ["Button", "ButtonLink", "IconButton"] },
  ],
  "design-system/no-rebuilt-primitives": [
    "error",
    { elements: { button: "Button, IconButton or Chip" } },
  ],
  // import layering
  "design-system/one-way-imports": [
    "error",
    { layers: ["components/ui", "components", "app"] },
  ],
  "design-system/no-cross-surface-imports": [
    "error",
    { surfaces: ["components"], shared: ["hooks"] },
  ],
} as const;

export default defineConfig(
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

        "jsx-a11y/click-events-have-key-events": "off",
        "jsx-a11y/no-static-element-interactions": "off",
        "jsx-a11y/no-noninteractive-element-interactions": "off",
        "jsx-a11y/prefer-tag-over-role": "off",
        "jsx-a11y/label-has-associated-control": "off",
        "jsx-a11y/no-autofocus": "off",
        "shadcn/no-raw-colors": "error",

        ...designSystem,
      },
      overrides: [
        {
          files: ["scripts/**", "utils/chunking/**"],
          rules: {
            "typescript/no-explicit-any": "warn",
            "typescript/no-require-imports": "off",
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
        { name: "design-system", specifier: "outtrue" },
      ],
      settings: {
        shadcn: {
          componentImports: ["^@/components/"],
          note: "Use role tokens from app/globals.css (text-primary, bg-surface, border-line).",
        },
        "design-system": {
          alias: { "@/": "" },
          primitives: "components/ui",
          functions: ["cx"],
        },
      },
    },
    baseline
  )
);
