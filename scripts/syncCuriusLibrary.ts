/**
 * Backfill or update the local Curius copy in Neon, and optionally write a
 * gzipped JSONL snapshot.
 *
 *   pnpm curius:sync              # full upsert of every save
 *   pnpm curius:sync:incremental  # newest pages until unchanged
 *   pnpm curius:export            # write curius-export/curius-saves.jsonl.gz
 *   pnpm curius:export -- --out /tmp/saves.jsonl.gz
 *
 * A full sync refuses to soft-delete more than max(25, 1%) of live saves.
 * Pass --allow-mass-delete only after checking Curius really lost them.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { curiusSql, ensureCuriusTables } from "@/utils/curiusDb";
import { CURIUS_CLI_DEADLINE_MS } from "@/utils/curiusInvariants";
import { exportCuriusSnapshot, syncCuriusLibrary } from "@/utils/curiusSync";

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function option(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  if (index === -1) return undefined;
  return process.argv[index + 1];
}

function loadLocalEnv() {
  if (process.env.POSTGRES_URL) return;
  const files = [".env.local", ".env"];
  for (const file of files) {
    try {
      const text = readFileSync(file, "utf8");
      for (const line of text.split("\n")) {
        const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
        if (!match || process.env[match[1]]) continue;
        process.env[match[1]] = match[2];
      }
    } catch (error) {
      // A missing env file is expected; anything else is worth knowing.
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
}

async function main() {
  loadLocalEnv();
  if (!process.env.POSTGRES_URL) {
    throw new Error("POSTGRES_URL is required");
  }
  const wantExport = hasFlag("--export") || hasFlag("--export-only");
  if (hasFlag("--export-only")) {
    await ensureCuriusTables(curiusSql());
  } else {
    const mode = hasFlag("--incremental") ? "incremental" : "full";
    const result = await syncCuriusLibrary(mode, {
      export: hasFlag("--r2") ? "always" : "never",
      allowMassDelete: hasFlag("--allow-mass-delete"),
      deadlineMs: CURIUS_CLI_DEADLINE_MS,
    });
    const { counts } = result;
    console.log(
      JSON.stringify(
        {
          mode: result.mode,
          fetched: result.fetched,
          upserted: result.upserted,
          unchanged: result.unchanged,
          deleted: result.deleted,
          restored: result.restored,
          exportKey: result.exportKey,
          exportError: result.exportError,
          counts,
          measured: {
            saves: 3202,
            highlights: 1708,
            comments: 83,
            notes: 159,
            savesWithHighlights: 592,
            savesWithComments: 51,
          },
        },
        null,
        2
      )
    );
    if (result.exportError) process.exitCode = 1;
  }
  if (wantExport) {
    const body = await exportCuriusSnapshot();
    const out =
      option("--out") ??
      path.join(process.cwd(), "curius-export", "curius-saves.jsonl.gz");
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, body);
    console.log(`wrote ${out} (${body.length} bytes gzipped)`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
