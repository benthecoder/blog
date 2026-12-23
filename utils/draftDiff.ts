import { file, type Change } from "@lukeed/diff";

type DiffKind = "same" | "removed" | "added";

export type DiffRun = { kind: DiffKind; text: string };

export type DraftDiff = {
  runs: DiffRun[];
  /** Words only in the saved version. */
  removed: number;
  /** Words only in the current draft. */
  added: number;
};

const KINDS: Record<Change[0], DiffKind> = {
  [-1]: "removed",
  [0]: "same",
  [1]: "added",
};

function countWords(text: string): number {
  const words = text.trim();
  return words ? words.split(/\s+/).length : 0;
}

/**
 * Word-level redline from the last saved version to the current draft.
 * Neighbouring segments of one kind are joined into a single run.
 */
export function draftDiff(saved: string, draft: string): DraftDiff {
  const runs: DiffRun[] = [];
  for (const [op, text] of file(saved, draft)) {
    if (!text) continue;
    const kind = KINDS[op];
    const last = runs.at(-1);
    if (last?.kind === kind) last.text += text;
    else runs.push({ kind, text });
  }
  let removed = 0;
  let added = 0;
  for (const run of runs) {
    if (run.kind === "removed") removed += countWords(run.text);
    else if (run.kind === "added") added += countWords(run.text);
  }
  return { runs, removed, added };
}

export function changeSummary({ removed, added }: DraftDiff): string {
  const parts: string[] = [];
  if (added > 0) parts.push(`+${added} ${added === 1 ? "word" : "words"}`);
  if (removed > 0)
    parts.push(`−${removed} ${removed === 1 ? "word" : "words"}`);
  return parts.length > 0 ? parts.join(" · ") : "only whitespace changed";
}
