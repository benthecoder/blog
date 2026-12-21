/**
 * Design drift check. Fails (exit 1, file:line) when a component reaches
 * around the design system. See `scripts/lib/designLint.ts` for the rules.
 *
 * If a hit is genuinely intentional, add it to ALLOW below with the reason.
 * Plain <button>s are checked by outtrue in `pnpm lint` (see
 * oxlint.config.mts).
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  collectDeclaredTokens,
  countByRule,
  lintDesign,
  type AllowEntry,
  type Finding,
} from "./lib/designLint";

/**
 * Intentional exceptions. `match` is the exact text the rule found.
 * An entry covers every occurrence in that file, so keep these narrow.
 */
const ALLOW: AllowEntry[] = [
  {
    file: "app/(sidebar)/now/SpotifyNowPlaying.tsx",
    match: "text-[13px]",
    reason:
      "between text-xs (12px) and text-sm (14px); the now-playing line is tuned to sit with the album art",
  },
  {
    file: "components/visualizations/Heatmap.tsx",
    match: "text-[8px]",
    reason:
      "month and weekday labels on a 12px cell grid; smaller than the 9px text-3xs floor on purpose",
  },
  {
    file: "components/visualizations/Heatmap.tsx",
    match: "h-[12px]",
    reason: "row height of the 12px cell grid on small screens",
  },
  {
    file: "components/visualizations/Heatmap.tsx",
    match: "md:h-[14px]",
    reason: "row height of the 14px cell grid from md and up",
  },
  {
    file: "components/visualizations/Heatmap.tsx",
    match: "w-[9px]",
    reason: "weekday gutter sized to a single character on the 12px cell grid",
  },
  {
    file: "components/visualizations/Timeline.tsx",
    match: "min-w-[60px]",
    reason: "year column sized to the date labels on a small screen",
  },
  {
    file: "components/visualizations/Timeline.tsx",
    match: "sm:min-w-[70px]",
    reason: "year column sized to the date labels from sm and up",
  },
  {
    file: "components/visualizations/Timeline.tsx",
    match: "min-w-[80px]",
    reason: "event date column sized to the date labels on a small screen",
  },
  {
    file: "components/visualizations/Timeline.tsx",
    match: "sm:min-w-[90px]",
    reason: "event date column sized to the date labels from sm and up",
  },
  {
    file: "app/admin/edit/[slug]/Editor.tsx",
    match: "max-w-[620px]",
    reason:
      "narrow editor preview width, a named preset rather than a scale step",
  },
  {
    file: "app/admin/edit/[slug]/Editor.tsx",
    match: "max-w-[760px]",
    reason:
      "default editor preview width, a named preset rather than a scale step",
  },
  {
    file: "app/admin/edit/[slug]/Editor.tsx",
    match: "max-w-[960px]",
    reason:
      "wide editor preview width, a named preset rather than a scale step",
  },
  {
    file: "app/admin/edit/[slug]/DefineBubble.tsx",
    match: "w-[36rem]",
    reason: "two-column definition + thesaurus popover; wider than the scale",
  },
  {
    file: "app/(sidebar)/connections/page.tsx",
    match: "min-h-[27rem]",
    reason: "reserved height for the knowledge map canvas on a small screen",
  },
  {
    file: "app/(sidebar)/connections/page.tsx",
    match: "sm:min-h-[33rem]",
    reason: "reserved height for the knowledge map canvas from sm and up",
  },
  {
    file: "components/visualizations/KnowledgeMap.tsx",
    match: "h-[22rem]",
    reason: "map canvas height on a small screen; not a spacing-scale token",
  },
  {
    file: "components/visualizations/KnowledgeMap.tsx",
    match: "sm:h-[28rem]",
    reason: "map canvas height from sm and up; not a spacing-scale token",
  },
];

const ROOTS = ["app", "components"];

function walk(
  dir: string,
  keep: (file: string) => boolean,
  out: string[] = []
) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      walk(full, keep, out);
    } else if (keep(full)) {
      out.push(full);
    }
  }
  return out;
}

const isSource = (file: string) =>
  (file.endsWith(".tsx") || file.endsWith(".ts")) &&
  !file.endsWith(".test.tsx") &&
  !file.endsWith(".test.ts");

function readAll(files: string[]) {
  return files.sort().map((file) => ({
    file: file.split(path.sep).join("/"),
    source: readFileSync(file, "utf8"),
  }));
}

function formatFinding(finding: Finding): string {
  return `${finding.file}:${finding.line}:${finding.column} ${finding.rule} ${finding.match} (${finding.hint})`;
}

const sourceFiles = readAll(ROOTS.flatMap((root) => walk(root, isSource)));
const cssFiles = readAll(
  ROOTS.flatMap((root) => walk(root, (file) => file.endsWith(".css")))
);

// Declarations may live in any stylesheet or module, including .css files
// the other rules don't lint, plus Tailwind's own default theme.
const declaredTokens = collectDeclaredTokens([
  ...sourceFiles,
  ...cssFiles,
  {
    file: "tailwindcss/theme.css",
    source: readFileSync(
      path.join("node_modules", "tailwindcss", "theme.css"),
      "utf8"
    ),
  },
]);

// Stylesheets get only the unknown-token rule: their raw colors are the
// tokens themselves.
const findings = [
  ...lintDesign(sourceFiles, { allow: ALLOW, declaredTokens }),
  ...lintDesign(cssFiles, {
    allow: ALLOW,
    declaredTokens,
    only: ["unknown-token"],
  }),
].sort(
  (a, b) =>
    a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column
);

for (const finding of findings) {
  console.log(formatFinding(finding));
}

if (findings.length > 0) {
  const parts = Object.entries(countByRule(findings)).map(
    ([rule, n]) => `${n} ${rule}`
  );
  console.error(
    `\n${findings.length} design drift ${
      findings.length === 1 ? "error" : "errors"
    } (${parts.join(", ")})`
  );
  process.exit(1);
}
console.log("design lint: no drift");
