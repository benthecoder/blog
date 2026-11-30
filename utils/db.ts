import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { requireEnv } from "./env";

/** Request-path queries: a slow Neon wake-up fails the request, not the page. */
export const DATABASE_TIMEOUT_MS = 10_000;

export type Sql = NeonQueryFunction<false, false>;

/**
 * A Neon client whose deadline is chosen at the call site. `timeoutMs` is
 * required on purpose: `null` (no deadline) is for local scripts and callers
 * that pass their own per-query signal, and must be written out.
 * The timer starts now and covers every query made through this client.
 */
export function connectDatabase({
  timeoutMs,
  signal,
}: {
  timeoutMs: number | null;
  signal?: AbortSignal | undefined;
}): Sql {
  const signals = [
    ...(timeoutMs === null ? [] : [AbortSignal.timeout(timeoutMs)]),
    ...(signal ? [signal] : []),
  ];
  const fetchOptions =
    signals.length > 0 ? { signal: AbortSignal.any(signals) } : undefined;
  return neon(
    requireEnv("POSTGRES_URL"),
    fetchOptions ? { fetchOptions } : undefined
  );
}
