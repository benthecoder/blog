import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it } from "vitest";
import { loadEnvFiles } from "./env";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "env-files-"));
const keys = ["ENV_TEST_A", "ENV_TEST_B", "ENV_TEST_C"];
afterEach(() => {
  for (const key of keys) delete process.env[key];
});

it("loads files in order without overriding what is already set", () => {
  const first = path.join(dir, ".env");
  const second = path.join(dir, ".env.local");
  fs.writeFileSync(first, 'ENV_TEST_A=first\nENV_TEST_B="quoted # kept"\n');
  fs.writeFileSync(second, "ENV_TEST_A=second\nENV_TEST_C=local\n");
  process.env.ENV_TEST_C = "preset";
  loadEnvFiles([first, second, path.join(dir, "missing.env")]);
  expect(process.env.ENV_TEST_A).toBe("first");
  expect(process.env.ENV_TEST_B).toBe("quoted # kept");
  expect(process.env.ENV_TEST_C).toBe("preset");
});
