import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname),
    },
  },
  test: {
    // A syntactically valid but unreachable database: code under test can
    // build a client (utils/db requires the variable) but never reach Neon.
    env: { POSTGRES_URL: "postgres://vitest:vitest@vitest.invalid/vitest" },
    include: [
      "app/**/*.test.ts",
      "utils/**/*.test.ts",
      "config/**/*.test.ts",
      "scripts/**/*.test.ts",
    ],
  },
});
