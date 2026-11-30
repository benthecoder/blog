import "server-only";
import { upstashPipeline } from "@/utils/upstash";

const TIMEOUT_MS = 500;
type RateLimitResult =
  | { ok: true; retryAfter: number }
  | { ok: false; retryAfter: number; reason: "limit" | "unavailable" };

export const rateLimitKey = (
  scope: string,
  viewer: string,
  nowMs: number,
  windowSeconds: number
) => `ratelimit:${scope}:${viewer}:${Math.floor(nowMs / 1000 / windowSeconds)}`;

export const retryAfterSeconds = (nowMs: number, windowSeconds: number) =>
  windowSeconds - (Math.floor(nowMs / 1000) % windowSeconds);

/**
 * Fixed-window per-viewer limit.
 *
 * Fault model: when Upstash is down or slower than TIMEOUT_MS, read routes
 * (search, views) fail open, because losing the limit for a minute is cheaper
 * than losing the page. Credential and write routes (login, contact messages, thought publish)
 * pass failOpen: false and refuse instead. Either way the outage is logged.
 */
export async function checkRateLimit({
  scope,
  viewer,
  limit,
  windowSeconds,
  failOpen,
}: {
  scope: string;
  viewer: string;
  limit: number;
  windowSeconds: number;
  /** Required: every caller states its fault model. */
  failOpen: boolean;
}): Promise<RateLimitResult> {
  const now = Date.now();
  const retryAfter = retryAfterSeconds(now, windowSeconds);
  const key = rateLimitKey(scope, viewer, now, windowSeconds);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const [count] = await Promise.race([
      upstashPipeline([
        ["INCR", key],
        ["EXPIRE", key, windowSeconds, "NX"],
      ]),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS);
      }),
    ]);
    return Number(count) <= limit
      ? { ok: true, retryAfter }
      : { ok: false, retryAfter, reason: "limit" };
  } catch (error) {
    console.warn(
      `rate limit unavailable for ${scope}; failing ${failOpen ? "open" : "closed"}:`,
      error instanceof Error ? error.message : error
    );
    return failOpen
      ? { ok: true, retryAfter }
      : { ok: false, retryAfter, reason: "unavailable" };
  } finally {
    clearTimeout(timer);
  }
}
