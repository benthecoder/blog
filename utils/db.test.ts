import { afterEach, expect, it, vi } from "vitest";

const neon = vi.hoisted(() => vi.fn(() => "client"));
vi.mock("@neondatabase/serverless", () => ({ neon }));

import { connectDatabase } from "./db";
import { requireEnv } from "./env";

afterEach(() => {
  vi.unstubAllEnvs();
  neon.mockClear();
});

it("names a missing variable", () => {
  vi.stubEnv("POSTGRES_URL", " ");
  expect(() => requireEnv("POSTGRES_URL")).toThrow("POSTGRES_URL is not set");
  expect(() => connectDatabase({ timeoutMs: 1_000 })).toThrow(/POSTGRES_URL/);
  expect(neon).not.toHaveBeenCalled();
});

it("puts the chosen deadline on every query and none when asked", () => {
  vi.stubEnv("POSTGRES_URL", "postgres://u:p@host/db");
  connectDatabase({ timeoutMs: 1_000 });
  const [, options] = neon.mock.calls[0] as unknown as [
    string,
    { fetchOptions: { signal: AbortSignal } },
  ];
  expect(options.fetchOptions.signal).toBeInstanceOf(AbortSignal);
  connectDatabase({ timeoutMs: null });
  expect(neon.mock.calls[1]).toEqual(["postgres://u:p@host/db", undefined]);
});
