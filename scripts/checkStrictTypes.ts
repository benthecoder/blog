/**
 * Ratchet for the strictest TypeScript flags. `noUncheckedIndexedAccess` and
 * `exactOptionalPropertyTypes` report ~600 existing errors, so they are not in
 * tsconfig yet. This runs tsc with them on and fails only when a file gets
 * worse than scripts/strict-baseline.json. Fix a file, then shrink the
 * baseline with `pnpm typecheck:strict --update`.
 */
import { spawnSync } from "node:child_process";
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

const tsc = spawnSync(
  "pnpm",
  [
    "exec",
    "tsc",
    "--noEmit",
    "--pretty",
    "false",
    "--incremental",
    "false",
    ...STRICT_FLAGS,
  ],
  { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
);
if (tsc.error) throw tsc.error;
const current = countStrictErrors(tsc.stdout);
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
