import fs from "node:fs";

/**
 * Load each file into process.env with Node's own parser, in order. As with
 * dotenv, a variable that is already set wins, and a missing file is skipped.
 */
export function loadEnvFiles(files: readonly string[]): void {
  for (const file of files) {
    if (fs.existsSync(file)) process.loadEnvFile(file);
  }
}
