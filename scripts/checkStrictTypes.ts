/**
 * Ratchet for the strictest TypeScript flags. `noUncheckedIndexedAccess` and
 * `exactOptionalPropertyTypes` report ~600 existing errors, so they are not in
 * tsconfig yet. This runs the native TypeScript compiler (tsgo, from
 * `@typescript/native`) with them on and fails only when a file gets
 * worse than scripts/strict-baseline.json. Fix a file, then shrink the
 * baseline with `pnpm typecheck:strict --update`.
 */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  compareStrictBaseline,
  countStrictErrors,
  type StrictCounts,
} from "./lib/strictBaseline";

const BASELINE_JSON = path.join("scripts", "strict-baseline.json");
const STRICT_FLAGS = [
  "--noUncheckedIndexedAccess",
  "--exactOptionalPropertyTypes",
];

// Resolve the native compiler directly so the ratchet never falls back to the
// TypeScript 6 `tsc6` kept for the compiler API.
const nativeCompiler = path.join(
  path.dirname(
    createRequire(import.meta.url).resolve("@typescript/native/package.json")
  ),
  "bin",
  "tsc"
);

const checked = spawnSync(
  process.execPath,
  [
    nativeCompiler,
    "--noEmit",
    "--pretty",
    "false",
    "--incremental",
    "false",
    ...STRICT_FLAGS,
  ],
  { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
);
if (checked.error) throw checked.error;
// 0 is clean and 1 or 2 means type errors, which the baseline expects.
// Anything else (a crash, a bad flag) must fail loudly, not count as zero.
if (checked.status === null || checked.status > 2) {
  throw new Error(
    `native tsc exited with ${checked.status ?? checked.signal}:\n${checked.stderr}`
  );
}
const current = countStrictErrors(checked.stdout);
const total = Object.values(current).reduce((sum, n) => sum + n, 0);

if (process.argv.includes("--update")) {
  const sorted = Object.fromEntries(
    Object.entries(current).sort(([a], [b]) => a.localeCompare(b))
  );
  writeFileSync(BASELINE_JSON, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(
    `wrote ${BASELINE_JSON}: ${total} errors in ${Object.keys(current).length} files`
  );
  process.exit(0);
}

const baseline = JSON.parse(
  readFileSync(BASELINE_JSON, "utf8")
) as StrictCounts;
const { regressions, improvements } = compareStrictBaseline(current, baseline);
for (const { file, baseline: allowed, current: found } of regressions) {
  console.log(`${file}: ${found} strict errors (baseline ${allowed})`);
}
if (improvements.length > 0) {
  console.log(
    `${improvements.length} files improved; run pnpm typecheck:strict --update to lock it in`
  );
}
if (regressions.length > 0) {
  console.error(`\nstrict types regressed in ${regressions.length} files`);
  process.exit(1);
}
console.log(`strict types: ${total} baselined errors, no regressions`);
