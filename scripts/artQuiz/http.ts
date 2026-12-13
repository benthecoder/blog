// Polite fetch for the open-data APIs the art quiz reads: one user agent
// (Wikimedia requires it), retries with backoff, and a small worker pool.
export const USER_AGENT = "bneo.xyz art quiz (https://bneo.xyz; pnpm art:sync)";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function fetchJson(
  url: string,
  init: {
    method?: string;
    body?: URLSearchParams;
    headers?: Record<string, string>;
  } = {},
  attempts = 7
): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, {
      ...init,
      headers: { "User-Agent": USER_AGENT, ...init.headers },
    }).catch(() => null);
    if (res?.status === 404) return null;
    // A query that times out mid-stream still answers 200, with broken JSON.
    const json = res?.ok ? await res.json().catch(() => undefined) : undefined;
    if (json !== undefined) return json;
    if (attempt >= attempts)
      throw new Error(
        `${res?.status ?? "network error"} from ${url.slice(0, 160)}`
      );
    const wait = Number(res?.headers.get("retry-after"));
    await sleep(wait > 0 ? wait * 1000 : 1000 * 2 ** attempt);
  }
}

/** Runs `task` over `items` with at most `width` in flight, keeping order. */
export async function pool<T, R>(
  items: readonly T[],
  width: number,
  task: (item: T) => Promise<R>
): Promise<R[]> {
  const out: R[] = Array.from({ length: items.length });
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(width, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await task(items[i] as T);
      }
    })
  );
  return out;
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}
