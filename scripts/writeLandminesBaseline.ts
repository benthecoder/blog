/**
 * Rewrite lint/landmines-baseline.json from a clean recommended run
 * (no allow lists), so only new landmines fail after `pnpm lint:baseline`.
 */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "lint", "landmines-baseline.json");
const result = spawnSync(
  "pnpm",
  ["exec", "oxlint", "-c", "lint/landmines.oxlintrc.json", "-f", "json", "."],
  { cwd: ROOT, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }
);
if (result.error) throw result.error;
const parsed = JSON.parse(result.stdout) as {
  diagnostics: Array<{ code: string; filename: string }>;
};
const counts: Record<string, Record<string, number>> = {};
for (const diagnostic of parsed.diagnostics) {
  if (!diagnostic.code?.startsWith("landmines(")) continue;
  const rule = diagnostic.code.replace(/^landmines\(|\)$/g, "");
  const file = diagnostic.filename.replace(`${ROOT}/`, "");
  const byFile = (counts[rule] ??= {});
  byFile[file] = (byFile[file] ?? 0) + 1;
}
const stable: Record<string, Record<string, number>> = {};
for (const rule of Object.keys(counts).sort()) {
  const byFile = counts[rule]!;
  stable[rule] = Object.fromEntries(
    Object.keys(byFile)
      .sort()
      .map((file) => [file, byFile[file]!])
  );
}
writeFileSync(OUT, `${JSON.stringify(stable, null, 2)}\n`);
const total = Object.values(stable).reduce(
  (sum, files) => sum + Object.values(files).reduce((a, b) => a + b, 0),
  0
);
console.log(
  `wrote ${OUT} (${total} hits across ${Object.keys(stable).length} rules)`
);
