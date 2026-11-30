import { expect, it } from "vitest";
import { compareStrictBaseline, countStrictErrors } from "./strictBaseline";

it("counts tsc errors per file and ignores other lines", () => {
  const output = [
    "utils/a.ts(1,2): error TS2532: Object is possibly 'undefined'.",
    "utils/a.ts(9,1): error TS2322: Type 'undefined' is not assignable.",
    "  Type 'undefined' is not assignable to type 'string'.",
    "app\\b.tsx(3,4): error TS2532: Object is possibly 'undefined'.",
  ].join("\n");
  expect(countStrictErrors(output)).toEqual({
    "utils/a.ts": 2,
    "app/b.tsx": 1,
  });
});

it("fails on any file that gets worse, including new files", () => {
  const result = compareStrictBaseline(
    { "a.ts": 3, "b.ts": 1, "new.ts": 1 },
    { "a.ts": 3, "b.ts": 2 }
  );
  expect(result.regressions.map((entry) => entry.file)).toEqual(["new.ts"]);
  expect(result.improvements).toEqual([
    { file: "b.ts", baseline: 2, current: 1 },
  ]);
});
