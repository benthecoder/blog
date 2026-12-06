/**
 * no-test-doubles has no per-file allow list in landmines, so oxlint turns
 * it off on already-baselined files and this script ratchets the counts.
 * A file over or under its count fails, same as the plugin's own allow lists.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const baseline = JSON.parse(
  readFileSync(path.join(ROOT, "lint", "landmines-baseline.json"), "utf8")
) as Record<string, Record<string, number>>;
const allowed = baseline["no-test-doubles"] ?? {};
const result = spawnSync(
  "pnpm",
  ["exec", "oxlint", "-c", "lint/landmines.oxlintrc.json", "-f", "json", "."],
  { cwd: ROOT, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }
);
if (result.error) throw result.error;
if (!result.stdout.trim().startsWith("{")) {
  console.error(result.stderr || result.stdout || "oxlint produced no JSON");
  process.exit(1);
}
const parsed = JSON.parse(result.stdout) as {
  diagnostics: Array<{ code: string; filename: string }>;
};
const found: Record<string, number> = {};
for (const diagnostic of parsed.diagnostics) {
  if (!diagnostic.code?.includes("no-test-doubles")) continue;
  const file = diagnostic.filename.replace(`${ROOT}/`, "");
  found[file] = (found[file] ?? 0) + 1;
}
const problems: string[] = [];
for (const file of new Set([...Object.keys(allowed), ...Object.keys(found)])) {
  const have = found[file] ?? 0;
  const want = allowed[file] ?? 0;
  if (have > want) {
    problems.push(
      want === 0
        ? `${file} has ${have} no-test-doubles violation${have === 1 ? "" : "s"}`
        : `${file} has ${have} no-test-doubles violations; baseline allows ${want}`
    );
  } else if (have < want) {
    problems.push(
      `${file} has ${have} of the ${want} no-test-doubles violations its baseline allows. Lower the baseline to ${have} so it only shrinks.`
    );
  }
}
if (problems.length > 0) {
  for (const problem of problems) console.error(problem);
  process.exit(1);
}
