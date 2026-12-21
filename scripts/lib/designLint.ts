/**
 * Design-system lint: token and component rules for app/ and components/.
 *
 *   hex, palette, rgb, mode-token  raw colors (also enforced by @shadcn/lint
 *                                  no-raw-colors in `pnpm lint`)
 *   one-off                        arbitrary px/rem values such as p-[13px]
 *   limit-per-view                 more than one solid Button in a file
 *   unknown-token                  var(--x) where nothing declares --x: a typo
 *                                  or a token that was renamed or deleted
 *
 * Every rule fails the check. Limit-per-view skips the /design specimen page.
 *
 * These rules read raw text, so they also catch a class string or color that
 * sits in a local object or a data array, which the outtrue rules in
 * `pnpm lint` don't follow. A plain <button> is outtrue's
 * no-rebuilt-primitives now, ratcheted in lint/design-system-baseline.json.
 */
export type Finding = {
  file: string;
  line: number;
  column: number;
  rule: string;
  match: string;
  hint: string;
};

export type AllowEntry = {
  file: string;
  match: string;
  reason: string;
};

/** The specimen page renders every variant on purpose. */
export const SPECIMEN_FILES = ["app/design/page.tsx"] as const;

const PALETTE =
  "red|green|blue|gray|zinc|slate|neutral|stone|amber|yellow|orange|sky|indigo|purple|pink|rose|emerald|teal";
const PREFIX = "text|bg|border|ring|outline|fill|stroke|from|to|via";

const HEX_RE =
  /(?<=["'`(\s[:])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g;
const PALETTE_RE = new RegExp(
  `(?<![\\w-])(?:${PREFIX})-(?:(?:${PALETTE})-\\d{2,3}|black|white)(?![\\w-])`,
  "g"
);
const RGB_RE = /\brgba?\s*\(/g;
const MODE_TOKEN_RE =
  /(?<![:\w-])bg-chalk(?:-[a-z]+)?(?![\w-])|\bdark:(?:text|bg|border|ring|outline|fill|stroke)-ink(?:-[a-z]+)?(?![\w-])/g;
/** A single px/rem number in brackets: p-[13px], h-[22rem], not max-w-[65ch]. */
const ONE_OFF_RE =
  /(?<![\w-])(?:[\w:/.-]+?:)*[\w-]+-\[[+-]?\d*\.?\d+(?:px|rem)\]/g;
const BUTTON_OPEN_RE = /<(Button|ButtonLink)(?=[\s>/])/g;
const SOLID_VARIANT_RE = /\bvariant\s*=\s*(?:\{\s*)?["']solid["']/;

const HINTS = {
  hex: "use a role or token from app/globals.css",
  palette: "use a role (accent, danger, line...) or night/NN for an overlay",
  rgb: "use a role or token from app/globals.css instead of raw rgb/rgba",
  "mode-token":
    "pair ink-* in light mode and chalk-* behind dark:, or use a role token",
  "one-off-text": "use text-3xs / text-2xs / text-caption / text-xs",
  "one-off":
    "use a spacing or size token (p-3, gap-4, w-8, h-16, rounded-sm) instead of a one-off [Npx]/[Nrem]",
  "limit-per-view":
    'more than 1 solid <Button> in this view. Two solid pills compete; use variant="outline" or "quiet" for the rest',
  "unknown-token":
    "no stylesheet, inline style, or next/font declaration defines this custom property",
} as const;

/**
 * Custom properties that come from outside the repo's own CSS:
 * Tailwind's default theme, and the --shiki-dark* variables Shiki writes on
 * each highlighted token for its dark theme.
 */
export const EXTERNAL_TOKEN_PREFIXES = ["--tw-", "--shiki-"] as const;

const CSS_DECL_RE = /(?:^|[\s{;(])(--[A-Za-z0-9_-]+)\s*:/gm;
const PROPERTY_RULE_RE = /@property\s+(--[A-Za-z0-9_-]+)/g;
/** "--x": value, '--x': value, [--x:value] in a class, variable: "--x". */
const CODE_DECL_RE =
  /["'`](--[A-Za-z0-9_-]+)["'`]\s*:|\[(--[A-Za-z0-9_-]+):|\bvariable:\s*["'`](--[A-Za-z0-9_-]+)["'`]|setProperty\(\s*["'`](--[A-Za-z0-9_-]+)["'`]/g;
const VAR_REF_RE = /var\(\s*(--[A-Za-z0-9_-]+)/g;

/** Every custom property the given stylesheets and modules declare. */
export function collectDeclaredTokens(
  sources: { file: string; source: string }[]
): Set<string> {
  const declared = new Set<string>();
  for (const { file, source } of sources) {
    const text = stripComments(source);
    if (file.endsWith(".css")) {
      for (const m of text.matchAll(CSS_DECL_RE)) {
        if (m[1]) declared.add(m[1]);
      }
      for (const m of text.matchAll(PROPERTY_RULE_RE)) {
        if (m[1]) declared.add(m[1]);
      }
    } else {
      for (const m of text.matchAll(CODE_DECL_RE)) {
        const name = m[1] ?? m[2] ?? m[3] ?? m[4];
        if (name) declared.add(name);
      }
    }
  }
  return declared;
}

/** Blank out comments but keep newlines, so line numbers stay put. */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "))
    .replace(
      /(^|[^:"'`\\])\/\/[^\n]*/g,
      (c, lead: string) => lead + " ".repeat(c.length - lead.length)
    );
}

function isExternalToken(name: string): boolean {
  return EXTERNAL_TOKEN_PREFIXES.some((prefix) => name.startsWith(prefix));
}

function oneOffHint(match: string): string {
  return /(?:^|:)text-\[/.test(match)
    ? HINTS["one-off-text"]
    : HINTS["one-off"];
}

function isCommentLine(line: string): boolean {
  return /^\s*(\/\/|\*|\/\*)/.test(line);
}

function lineColumn(
  source: string,
  index: number
): { line: number; column: number } {
  const upto = source.slice(0, index);
  const line = upto.split("\n").length;
  const column = index - upto.lastIndexOf("\n");
  return { line, column };
}

function lineAt(source: string, index: number): string {
  const start = source.lastIndexOf("\n", index - 1) + 1;
  const end = source.indexOf("\n", index);
  return source.slice(start, end === -1 ? undefined : end);
}

function allowed(allow: AllowEntry[], file: string, match: string): boolean {
  return allow.some((entry) => entry.file === file && entry.match === match);
}

function openingTag(source: string, start: number): string | null {
  let quote: string | null = null;
  let braces = 0;
  for (let i = start + 1; i < source.length; i++) {
    const char = source[i];
    if (quote) {
      if (char === "\\") {
        i++;
        continue;
      }
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      quote = char;
    } else if (char === "{") {
      braces++;
    } else if (char === "}") {
      braces = Math.max(0, braces - 1);
    } else if (char === ">" && braces === 0) {
      return source.slice(start, i + 1);
    }
  }
  return null;
}

export type LintOptions = {
  allow?: AllowEntry[];
  specimenFiles?: readonly string[];
  /**
   * Declared custom properties (see collectDeclaredTokens). When given, every
   * var(--x) in the linted files must name one of them.
   */
  declaredTokens?: ReadonlySet<string>;
  /** Run only these rules, e.g. ["unknown-token"] for stylesheets. */
  only?: readonly string[];
};

export function lintDesign(
  files: { file: string; source: string }[],
  options: LintOptions = {}
): Finding[] {
  const allow = options.allow ?? [];
  const specimens = new Set(options.specimenFiles ?? SPECIMEN_FILES);
  const findings: Finding[] = [];
  const runs = (rule: string) => !options.only || options.only.includes(rule);

  const lineRules: Array<{
    rule: string;
    re: RegExp;
    hint: (match: string) => string;
  }> = [
    { rule: "hex", re: HEX_RE, hint: () => HINTS.hex },
    { rule: "palette", re: PALETTE_RE, hint: () => HINTS.palette },
    { rule: "rgb", re: RGB_RE, hint: () => HINTS.rgb },
    { rule: "mode-token", re: MODE_TOKEN_RE, hint: () => HINTS["mode-token"] },
    { rule: "one-off", re: ONE_OFF_RE, hint: oneOffHint },
  ];

  for (const { file, source } of files) {
    const lines = source.split("\n");
    lines.forEach((line, index) => {
      if (isCommentLine(line)) return;
      for (const rule of lineRules) {
        if (!runs(rule.rule)) continue;
        rule.re.lastIndex = 0;
        for (const match of line.matchAll(rule.re)) {
          if (allowed(allow, file, match[0])) continue;
          findings.push({
            file,
            line: index + 1,
            column: (match.index ?? 0) + 1,
            rule: rule.rule,
            match: match[0],
            hint: rule.hint(match[0]),
          });
        }
      }
    });

    if (options.declaredTokens && runs("unknown-token")) {
      const declared = options.declaredTokens;
      const text = stripComments(source);
      for (const match of text.matchAll(VAR_REF_RE)) {
        const name = match[1];
        if (!name || declared.has(name) || isExternalToken(name)) continue;
        if (allowed(allow, file, name)) continue;
        const index = match.index + match[0].lastIndexOf(name);
        const { line, column } = lineColumn(text, index);
        findings.push({
          file,
          line,
          column,
          rule: "unknown-token",
          match: name,
          hint: HINTS["unknown-token"],
        });
      }
    }

    if (!specimens.has(file) && runs("limit-per-view")) {
      const solid: Finding[] = [];
      BUTTON_OPEN_RE.lastIndex = 0;
      for (const match of source.matchAll(BUTTON_OPEN_RE)) {
        const index = match.index ?? 0;
        if (isCommentLine(lineAt(source, index))) continue;
        const tag = openingTag(source, index);
        if (!tag || !SOLID_VARIANT_RE.test(tag)) continue;
        const { line, column } = lineColumn(source, index);
        solid.push({
          file,
          line,
          column,
          rule: "limit-per-view",
          match: tag.trim().slice(0, 80),
          hint: HINTS["limit-per-view"],
        });
      }
      if (solid.length > 1) findings.push(...solid);
    }
  }

  findings.sort(
    (a, b) =>
      a.file.localeCompare(b.file) ||
      a.line - b.line ||
      a.column - b.column ||
      a.rule.localeCompare(b.rule)
  );
  return findings;
}

export function countByRule(findings: Finding[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const finding of findings) {
    counts[finding.rule] = (counts[finding.rule] ?? 0) + 1;
  }
  return counts;
}
