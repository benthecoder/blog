// Limits and invariants for the Curius copy in Neon. The sync deletes rows, so
// every bound here fails loudly instead of quietly returning less data.
import type { CuriusSave } from "@/utils/curiusSearch";

export const CURIUS_PAGE_SIZE = 100;
// 60 pages × 100 = 6,000 saves (3,202 in Nov 2026). Measured ~0.75 s per page,
// so a full fetch at the cap is ~45 s, inside CURIUS_CRON_DEADLINE_MS.
export const CURIUS_PAGES_MAX = 60;
export const CURIUS_PAGE_TIMEOUT_MS = 12_000;
export const CURIUS_UPSERT_ROWS_PER_BATCH = 80;
export const CURIUS_FULL_SYNC_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
export const CURIUS_EXPORT_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
// One missed weekly export is tolerated; two is an alert.
export const CURIUS_EXPORT_AGE_MS_MAX = 8 * 24 * 60 * 60 * 1000;
// A full sync may soft-delete at most max(25, 1%) of live saves unless the
// caller passes allowMassDelete. Curius returning a short list must never
// look like Benedict deleting his library.
export const CURIUS_DELETE_COUNT_FLOOR = 25;
const CURIUS_DELETE_FRACTION_MAX = 0.01;
// Vercel Hobby without fluid compute caps functions at 60 s. Every fetch and
// query shares one deadline that ends before the platform kills the function,
// so an overrun is a reported failure instead of a silent 504 mid-write.
export const CURIUS_CRON_DURATION_S_MAX = 60;
export const CURIUS_CRON_DEADLINE_MS = 50_000;
export const CURIUS_CLI_DEADLINE_MS = 10 * 60 * 1000;

/** Thrown when a sync would break an invariant; nothing is deleted after one. */
export class CuriusSyncError extends Error {
  override name = "CuriusSyncError";
}

export function softDeleteLimit(liveCount: number): number {
  assert(Number.isInteger(liveCount), "live count is an integer");
  assert(liveCount >= 0, "live count is not negative");
  return Math.max(
    CURIUS_DELETE_COUNT_FLOOR,
    Math.floor(liveCount * CURIUS_DELETE_FRACTION_MAX)
  );
}

/**
 * A full fetch that returns far fewer saves than are live is a Curius or
 * paging failure, not a mass deletion. Checked before any write.
 */
export function assertFetchCoversLive({
  fetchedCount,
  liveCount,
  allowMassDelete,
}: {
  fetchedCount: number;
  liveCount: number;
  allowMassDelete: boolean;
}): void {
  if (allowMassDelete) return;
  const missingCountMax = softDeleteLimit(liveCount);
  if (fetchedCount < liveCount - missingCountMax) {
    throw new CuriusSyncError(
      `curius returned ${fetchedCount} saves but ${liveCount} are live; ` +
        `refusing to continue (pass --allow-mass-delete if this is real)`
    );
  }
}

/** Ids to soft-delete after a full fetch: live rows Curius no longer returns. */
export function planSoftDeletes({
  liveIds,
  seenIds,
  allowMassDelete,
}: {
  liveIds: readonly string[];
  seenIds: ReadonlySet<string>;
  allowMassDelete: boolean;
}): string[] {
  if (seenIds.size === 0) {
    throw new CuriusSyncError("curius returned no saves; refusing to delete");
  }
  const deleteIds = liveIds.filter((id) => !seenIds.has(id));
  const deleteCountMax = softDeleteLimit(liveIds.length);
  if (!allowMassDelete && deleteIds.length > deleteCountMax) {
    throw new CuriusSyncError(
      `full sync would soft-delete ${deleteIds.length} of ${liveIds.length} ` +
        `saves (limit ${deleteCountMax}); pass --allow-mass-delete if this is real`
    );
  }
  return deleteIds;
}

export function exportIsDue(lastExportAt: Date | null, nowMs: number): boolean {
  if (!lastExportAt) return true;
  return nowMs - lastExportAt.getTime() >= CURIUS_EXPORT_INTERVAL_MS;
}

export function exportIsStale(
  lastExportAt: Date | null,
  nowMs: number
): boolean {
  if (!lastExportAt) return true;
  return nowMs - lastExportAt.getTime() > CURIUS_EXPORT_AGE_MS_MAX;
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`curius invariant: ${message}`);
}

/**
 * Invariants that toRecord (write path) and recordFromRow (read path) both
 * guarantee. Run on both sides of the database so a bug in either shows up
 * as a crash at the boundary, not as a quietly wrong reading list.
 */
export function assertCuriusSave(save: CuriusSave): void {
  assert(save.id.length > 0, "id is not empty");
  assert(save.id.trim() === save.id, "id has no surrounding whitespace");
  assert(save.url.length > 0, `url is not empty (${save.id})`);
  assert(
    !Number.isNaN(Date.parse(save.createdAt)),
    `createdAt is a date (${save.id})`
  );
  for (const tag of save.tags) {
    assert(tag.name.length > 0, `tag has a name (${save.id})`);
    assert(tag.slug.length > 0, `tag has a slug (${save.id})`);
  }
  for (const note of save.notes) {
    assert(note.trim().length > 0, `note is not blank (${save.id})`);
  }
  for (const passage of save.passages) {
    const hasText = passage.text.length > 0;
    const hasComment = passage.comments.length > 0;
    assert(hasText || hasComment, `passage is not empty (${save.id})`);
  }
  const passageTextCount = save.passages.filter((p) => p.text).length;
  assert(
    save.highlights.length === passageTextCount,
    `highlights match passages (${save.id})`
  );
}

/** Counts stored beside a row must agree with the row they describe. */
export function assertSaveCounts(
  save: CuriusSave,
  counts: { highlights: number; comments: number; notes: number }
): void {
  assert(counts.highlights === save.highlights.length, "highlight count");
  assert(counts.comments === save.comments.length, "comment count");
  assert(counts.notes === save.notes.length, "note count");
}
