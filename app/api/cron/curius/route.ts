/** Daily at 11:00 UTC (5am CST / 6am CDT). Vercel Hobby allows one run per day; a six-hour cadence would need Pro. */
import { verifyAdminPassword } from "@/utils/adminAuth";
import { CURIUS_CRON_DEADLINE_MS } from "@/utils/curiusInvariants";
import { shouldRunFullSync, syncCuriusLibrary } from "@/utils/curiusSync";

export const dynamic = "force-dynamic";
// Must stay a literal for Next's static analysis. curiusCron.test.ts asserts
// it equals CURIUS_CRON_DURATION_S_MAX and exceeds CURIUS_CRON_DEADLINE_MS.
export const maxDuration = 60;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return false;
  return verifyAdminPassword(header.slice("Bearer ".length), secret);
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return new Response("unauthorized", { status: 401 });
  }
  try {
    const full = await shouldRunFullSync();
    const result = await syncCuriusLibrary(full ? "full" : "incremental", {
      export: "due",
      allowMassDelete: false,
      deadlineMs: CURIUS_CRON_DEADLINE_MS,
    });
    // A failed or overdue backup fails the cron so Vercel shows it red,
    // instead of a warning nobody reads.
    const ok = result.exportError === null && !result.exportStale;
    if (!ok) {
      console.error("curius cron: export failed or stale", {
        exportError: result.exportError,
        exportStale: result.exportStale,
      });
    }
    return Response.json({ ok, ...result }, { status: ok ? 200 : 500 });
  } catch (error) {
    console.error("curius cron failed:", error);
    const message = error instanceof Error ? error.message : "sync failed";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
