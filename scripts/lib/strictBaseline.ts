/** Errors per file, keyed by repo-relative path. */
export type StrictCounts = Record<string, number>;

const ERROR_LINE = /^(.+?)\(\d+,\d+\): error TS\d+:/;

export function countStrictErrors(tscOutput: string): StrictCounts {
  const counts: StrictCounts = {};
  for (const line of tscOutput.split("\n")) {
    const match = ERROR_LINE.exec(line);
    if (!match) continue;
    const file = match[1]!.split("\\").join("/");
    counts[file] = (counts[file] ?? 0) + 1;
  }
  return counts;
}

export type StrictComparison = {
  /** Files with more errors than the baseline allows: the check fails. */
  regressions: { file: string; baseline: number; current: number }[];
  /** Files that improved: shrink the baseline so they cannot regress. */
  improvements: { file: string; baseline: number; current: number }[];
};

export function compareStrictBaseline(
  current: StrictCounts,
  baseline: StrictCounts
): StrictComparison {
  const files = [
    ...new Set([...Object.keys(current), ...Object.keys(baseline)]),
  ].sort();
  const comparison: StrictComparison = { regressions: [], improvements: [] };
  for (const file of files) {
    const allowed = baseline[file] ?? 0;
    const found = current[file] ?? 0;
    const entry = { file, baseline: allowed, current: found };
    if (found > allowed) comparison.regressions.push(entry);
    if (found < allowed) comparison.improvements.push(entry);
  }
  return comparison;
}
