// Relationships between limits, checked before anything runs. A constant
// that drifts past another (a fallback larger than the result list, a retry
// budget longer than a function may live) fails here, not in production.
import { expect, it } from "vitest";
import {
  CLUSTER_MAX_COUNT,
  CLUSTER_MIN_COUNT,
  CLUSTER_MIN_SIZE,
  EXTERNAL_FETCH_TIMEOUT_MS,
  MIN_QUOTE_LENGTH,
  MIN_SECTION_LENGTH,
  RETRY_COUNT_MAX,
  RETRY_DELAY_MS_INITIAL,
  SEARCH_CANDIDATE_LIMIT,
  SEARCH_DEADLINE_MS,
  SEARCH_FALLBACK_LIMIT,
  SEARCH_MAX_PER_POST,
  SEARCH_RESULT_LIMIT,
  THOUGHT_LINK_TITLE_CHARS_MAX,
  THOUGHT_MAX_LENGTH,
} from "./constants";

const VERCEL_FUNCTION_DURATION_MS_MAX = 60_000; // Hobby without fluid compute

it("orders the search limits", () => {
  expect(SEARCH_FALLBACK_LIMIT).toBeLessThanOrEqual(SEARCH_RESULT_LIMIT);
  expect(SEARCH_RESULT_LIMIT).toBeLessThanOrEqual(SEARCH_CANDIDATE_LIMIT);
  expect(SEARCH_MAX_PER_POST).toBeGreaterThanOrEqual(1);
  expect(SEARCH_MAX_PER_POST).toBeLessThan(SEARCH_RESULT_LIMIT);
});

it("fits request deadlines inside one function invocation", () => {
  expect(SEARCH_DEADLINE_MS).toBeLessThan(VERCEL_FUNCTION_DURATION_MS_MAX);
  expect(EXTERNAL_FETCH_TIMEOUT_MS).toBeLessThan(
    VERCEL_FUNCTION_DURATION_MS_MAX
  );
});

it("keeps the offline retry backoff bounded", () => {
  // Sum of the doubling delays: initial × (2^n - 1).
  const backoffMsTotal = RETRY_DELAY_MS_INITIAL * (2 ** RETRY_COUNT_MAX - 1);
  expect(backoffMsTotal).toBeLessThanOrEqual(5 * 60_000);
});

it("keeps clustering and chunking bounds consistent", () => {
  expect(CLUSTER_MIN_COUNT).toBeLessThan(CLUSTER_MAX_COUNT);
  expect(CLUSTER_MIN_SIZE).toBeGreaterThan(0);
  expect(MIN_QUOTE_LENGTH).toBeLessThan(MIN_SECTION_LENGTH);
});

it("keeps a thought's link title shorter than the thought limit", () => {
  expect(THOUGHT_LINK_TITLE_CHARS_MAX).toBeLessThan(THOUGHT_MAX_LENGTH);
});
