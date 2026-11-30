/** Daily at 11:00 UTC (5am CST / 6am CDT). Vercel Hobby allows one run per day; a six-hour cadence would need Pro. */
import { shouldRunFullSync, syncCuriusLibrary } from "@/utils/curiusSync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  return header === `Bearer ${secret}`;
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return new Response("unauthorized", { status: 401 });
  }
  try {
    const full = await shouldRunFullSync();
    const result = await syncCuriusLibrary(full ? "full" : "incremental", {
      export: full,
    });
    return Response.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "sync failed";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
