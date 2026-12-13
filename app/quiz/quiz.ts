import { z } from "zod";

/** Works wider than this ratio get a pannable frame. */
export const WIDE_RATIO = 2.5;

/** Clamped aspect ratio bounds for justified summary and gallery tiles. */
export const ROW_RATIO = { min: 0.6, max: 2.4 } as const;

const QuizItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  answer: z.string().min(1),
  group: z.string().min(1),
  image: z.string().min(1),
  tile: z.string().min(1).optional(),
  ratio: z.number().positive(),
  meta: z.string().optional(),
  medium: z.string().optional(),
  dimensions: z.string().optional(),
  note: z.string().optional(),
  sourceLabel: z.string().optional(),
  sourceUrl: z.string().url().optional(),
  pan: z
    .object({
      rtl: z.boolean().optional(),
      start: z.number().min(0).max(1).optional(),
    })
    .optional(),
});

export const QuizDeckSchema = z.array(QuizItemSchema);

export type QuizItem = z.infer<typeof QuizItemSchema>;

/** count: how many items share this answer, which ranks autocomplete ties. */
export type QuizChoice = { name: string; group: string; count: number };

export type QuizGroup = { name: string; count: number; answers: number };

export type QuizConfig = {
  /** Public URL to the JSON deck, fetched client-side so it stays out of RSC HTML. */
  dataUrl: string;
  /** Question prompt shown above the input (e.g. "who made this?"). */
  prompt: string;
  /** Accessible label for the answer input (e.g. "artist"). */
  answerLabel: string;
  /** Plural noun for answers in setup counts (e.g. "artists"). */
  answerNoun: string;
  /** Label for the filter groups on setup (e.g. "movements"). */
  groupLabel: string;
  /** Plural noun for items in counts (e.g. "works"). */
  itemNoun: string;
  /** Group counts computed on the server so setup renders immediately. */
  groups: QuizGroup[];
  lengths?: readonly number[];
};

export type Round = {
  item: QuizItem;
  misses: string[];
  outcome: "open" | "solved" | "revealed";
};

export type Game =
  | { phase: "setup" }
  | { phase: "playing"; rounds: Round[]; at: number }
  | { phase: "done"; rounds: Round[] };

export type JustifiedRow<T> = { items: T[]; sum: number; full: boolean };

export const isWide = (item: Pick<QuizItem, "ratio">) =>
  item.ratio > WIDE_RATIO;

export const readsRightToLeft = (item: Pick<QuizItem, "pan">) =>
  Boolean(item.pan?.rtl);

export const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Choices whose name matches what's typed, best match first: the whole name,
 * then the start of any word in it, then anywhere in it; ties go to the
 * choice with more items in the quiz. */
export function suggest(typed: string, choices: QuizChoice[]): QuizChoice[] {
  const q = fold(typed);
  if (!q) return [];
  const rank = (choice: QuizChoice) => {
    const name = fold(choice.name);
    if (name === q) return -1;
    if (name.split(" ").some((word) => word.startsWith(q))) return 1;
    if (q.length > 2 && name.includes(q)) return 2;
    return 3;
  };
  return choices
    .map((choice) => ({ choice, rank: rank(choice) }))
    .filter((m) => m.rank < 3)
    .sort((a, b) => a.rank - b.rank || b.choice.count - a.choice.count)
    .map((m) => m.choice);
}

/** The choice a typed answer means, or null when it names none or several. */
export function resolveAnswer(
  typed: string,
  choices: QuizChoice[]
): QuizChoice | null {
  const q = fold(typed);
  if (!q) return null;
  const exact = choices.find((c) => fold(c.name) === q);
  if (exact) return exact;
  const matches = suggest(typed, choices);
  return matches.length === 1 ? (matches[0] ?? null) : null;
}

function shuffle<T>(items: readonly T[], rng = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const held = out[i] as T;
    out[i] = out[j] as T;
    out[j] = held;
  }
  return out;
}

/** Shuffled items, one per answer before any answer repeats. */
export function deal(
  items: readonly QuizItem[],
  count: number,
  rng = Math.random
): Round[] {
  const byAnswer = new Map<string, QuizItem[]>();
  for (const item of shuffle(items, rng)) {
    const list = byAnswer.get(item.answer);
    if (list) list.push(item);
    else byAnswer.set(item.answer, [item]);
  }
  const piles = shuffle([...byAnswer.values()], rng);
  const order: QuizItem[] = [];
  while (order.length < items.length) {
    for (const pile of piles) {
      const next = pile.pop();
      if (next) order.push(next);
    }
  }
  return order
    .slice(0, count)
    .map((item) => ({ item, misses: [], outcome: "open" as const }));
}

export function deriveChoices(items: readonly QuizItem[]): QuizChoice[] {
  const byName = new Map<string, QuizChoice>();
  for (const item of items) {
    const existing = byName.get(item.answer);
    if (existing) existing.count++;
    else
      byName.set(item.answer, {
        name: item.answer,
        group: item.group,
        count: 1,
      });
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function summarizeGroups(
  items: readonly QuizItem[],
  order?: readonly string[]
): QuizGroup[] {
  const counts = new Map<string, number>();
  const answers = new Map<string, Set<string>>();
  for (const item of items) {
    counts.set(item.group, (counts.get(item.group) ?? 0) + 1);
    let set = answers.get(item.group);
    if (!set) {
      set = new Set<string>();
      answers.set(item.group, set);
    }
    set.add(item.answer);
  }
  const names = order
    ? [
        ...order.filter((name) => counts.has(name)),
        ...[...counts.keys()]
          .filter((name) => !order.includes(name))
          .sort((a, b) => a.localeCompare(b)),
      ]
    : [...counts.keys()].sort((a, b) => a.localeCompare(b));
  return names.map((name) => ({
    name,
    count: counts.get(name) ?? 0,
    answers: answers.get(name)?.size ?? 0,
  }));
}

export function rowRatio(item: Pick<QuizItem, "ratio">): number {
  return Math.min(ROW_RATIO.max, Math.max(ROW_RATIO.min, item.ratio));
}

/** Greedy justification: fill a row until its shared height drops to the
 * target, closing it at whichever break lands nearer the target. The last row
 * keeps the target height and sits left, like a paragraph's last line. */
export function justify<T>(
  entries: readonly T[],
  ratioOf: (entry: T) => number,
  width: number,
  target: number,
  gap: number
): JustifiedRow<T>[] {
  const rows: JustifiedRow<T>[] = [];
  let row: T[] = [];
  let sum = 0;
  const height = (n: number, s: number) => (width - gap * (n - 1)) / s;
  for (const entry of entries) {
    const r = ratioOf(entry);
    const h = height(row.length + 1, sum + r);
    if (h > target) {
      row.push(entry);
      sum += r;
      continue;
    }
    const before = row.length > 0 ? height(row.length, sum) : Infinity;
    if (before / target < target / h) {
      rows.push({ items: row, sum, full: true });
      row = [entry];
      sum = r;
    } else {
      rows.push({ items: [...row, entry], sum: sum + r, full: true });
      row = [];
      sum = 0;
    }
  }
  if (row.length > 0) rows.push({ items: row, sum, full: false });
  return rows;
}
