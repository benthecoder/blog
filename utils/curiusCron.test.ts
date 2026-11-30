import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  shouldRunFullSync: vi.fn(),
  syncCuriusLibrary: vi.fn(),
}));
vi.mock("@/utils/curiusSync", () => mocks);

import { GET, maxDuration } from "@/app/api/cron/curius/route";
import {
  CURIUS_CRON_DEADLINE_MS,
  CURIUS_CRON_DURATION_S_MAX,
  CURIUS_PAGES_MAX,
  CURIUS_PAGE_SIZE,
} from "./curiusInvariants";

const ok = {
  mode: "incremental",
  fetched: 100,
  upserted: 1,
  unchanged: 99,
  deleted: 0,
  restored: 0,
  counts: {},
  exportKey: null,
  exportError: null,
  exportStale: false,
};

function request(token?: string) {
  return new Request("https://bneo.xyz/api/cron/curius", {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
}

beforeEach(() => {
  process.env.CRON_SECRET = "s3cret";
  mocks.shouldRunFullSync.mockReset().mockResolvedValue(false);
  mocks.syncCuriusLibrary.mockReset().mockResolvedValue(ok);
});

it("keeps the function budget consistent", () => {
  expect(maxDuration).toBe(CURIUS_CRON_DURATION_S_MAX);
  // Leave time to answer after the shared deadline aborts the work.
  expect(CURIUS_CRON_DEADLINE_MS).toBeLessThanOrEqual(
    maxDuration * 1000 - 5_000
  );
  // At the measured ~0.75 s per page, the page cap fits in the deadline.
  expect(CURIUS_PAGES_MAX * 750).toBeLessThan(CURIUS_CRON_DEADLINE_MS);
  expect(CURIUS_PAGE_SIZE).toBe(100);
});

it("rejects a missing or wrong secret", async () => {
  expect((await GET(request())).status).toBe(401);
  expect((await GET(request("wrong"))).status).toBe(401);
  delete process.env.CRON_SECRET;
  expect((await GET(request("s3cret"))).status).toBe(401);
  expect(mocks.syncCuriusLibrary).not.toHaveBeenCalled();
});

it("runs with explicit options and reports success", async () => {
  const response = await GET(request("s3cret"));
  expect(response.status).toBe(200);
  expect(mocks.syncCuriusLibrary).toHaveBeenCalledWith("incremental", {
    export: "due",
    allowMassDelete: false,
    deadlineMs: CURIUS_CRON_DEADLINE_MS,
  });
});

it("fails the cron when the export fails", async () => {
  mocks.syncCuriusLibrary.mockResolvedValue({
    ...ok,
    exportError: "AccessDenied",
  });
  const response = await GET(request("s3cret"));
  expect(response.status).toBe(500);
  expect(await response.json()).toMatchObject({
    ok: false,
    exportError: "AccessDenied",
  });
});

it("fails the cron when the last export is over eight days old", async () => {
  mocks.syncCuriusLibrary.mockResolvedValue({ ...ok, exportStale: true });
  expect((await GET(request("s3cret"))).status).toBe(500);
});

it("fails the cron when a guard refuses the sync", async () => {
  mocks.syncCuriusLibrary.mockRejectedValue(new Error("refusing to continue"));
  const response = await GET(request("s3cret"));
  expect(response.status).toBe(500);
  expect(await response.json()).toMatchObject({
    ok: false,
    error: "refusing to continue",
  });
});
