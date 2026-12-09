"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import Image from "next/image";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { cx } from "@/components/ui/cx";
import {
  PAN_START,
  READS_RIGHT_TO_LEFT,
  WIDE_RATIO,
  type ArtSource,
  type ArtWork,
} from "@/config/artQuiz";

/** works: how many of theirs are in the quiz, which ranks suggestions. */
export type Artist = { name: string; movement: string; works: number };
export type MovementGroup = { name: string; works: number };

type Round = {
  work: ArtWork;
  misses: string[];
  outcome: "open" | "solved" | "revealed";
};

type Game =
  | { phase: "setup" }
  | { phase: "playing"; rounds: Round[]; at: number }
  | { phase: "done"; rounds: Round[] };

const LENGTHS = [10, 25, 50] as const;
/** Up to this many artists, the names stay on screen as a list to click. */
const LIST_LIMIT = 36;
const SUGGESTIONS = 8;

const SOURCE_LABEL: Record<ArtSource, string> = {
  met: "the Met",
  aic: "Art Institute of Chicago",
  cma: "Cleveland Museum of Art",
  commons: "Wikimedia Commons",
};

const isWide = (work: ArtWork) => work.ratio > WIDE_RATIO;
const readsRightToLeft = (work: ArtWork) =>
  READS_RIGHT_TO_LEFT.includes(work.movement);

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Artists whose name matches what's typed, best match first: the whole
 * name, then the start of any word in it, then anywhere in it; ties go to
 * the artist with more works in the quiz, so "mon" offers Monet first. */
function suggest(typed: string, artists: Artist[]): Artist[] {
  const q = fold(typed);
  if (!q) return [];
  const rank = (artist: Artist) => {
    const name = fold(artist.name);
    if (name === q) return -1;
    if (name.split(" ").some((word) => word.startsWith(q))) return 1;
    if (q.length > 2 && name.includes(q)) return 2;
    return 3;
  };
  return artists
    .map((artist) => ({ artist, rank: rank(artist) }))
    .filter((m) => m.rank < 3)
    .sort((a, b) => a.rank - b.rank || b.artist.works - a.artist.works)
    .map((m) => m.artist);
}

/** The artist a typed answer means, or null when it names none or several. */
function resolve(typed: string, artists: Artist[]): Artist | null {
  const q = fold(typed);
  const exact = artists.find((a) => fold(a.name) === q);
  if (exact) return exact;
  const matches = suggest(typed, artists);
  return matches.length === 1 ? (matches[0] ?? null) : null;
}

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const held = out[i] as T;
    out[i] = out[j] as T;
    out[j] = held;
  }
  return out;
}

/** Shuffled works, one per artist before any artist repeats. */
function deal(works: ArtWork[], count: number): Round[] {
  const byArtist = new Map<string, ArtWork[]>();
  for (const work of shuffle(works)) {
    byArtist.set(work.artist, [...(byArtist.get(work.artist) ?? []), work]);
  }
  const piles = shuffle([...byArtist.values()]);
  const order: ArtWork[] = [];
  while (order.length < works.length) {
    for (const pile of piles) {
      const next = pile.pop();
      if (next) order.push(next);
    }
  }
  return order
    .slice(0, count)
    .map((work) => ({ work, misses: [], outcome: "open" as const }));
}

export function ArtQuiz({
  artists,
  movements,
  works,
}: {
  artists: Artist[];
  movements: MovementGroup[];
  works: ArtWork[];
}) {
  const [length, setLength] = useState<number>(LENGTHS[0]);
  // The movements to quiz on. Empty means all, so the filter is never empty.
  const [picked, setPicked] = useState<string[]>([]);
  const [game, setGame] = useState<Game>({ phase: "setup" });

  const all = picked.length === 0;
  const on = (movement: string) => all || picked.includes(movement);
  const pool = works.filter((w) => on(w.movement));
  const choices = artists.filter((a) => on(a.movement));

  const start = () =>
    setGame({ phase: "playing", rounds: deal(pool, length), at: 0 });

  const round = game.phase === "playing" ? game.rounds[game.at] : undefined;
  if (game.phase === "playing" && round)
    return (
      <Play
        key={game.at}
        round={round}
        upcoming={game.rounds[game.at + 1]?.work}
        index={game.at}
        total={game.rounds.length}
        choices={choices}
        onSetup={() => setGame({ phase: "setup" })}
        onUpdate={(round) => {
          const rounds = game.rounds.with(game.at, round);
          setGame({ ...game, rounds });
        }}
        onNext={() =>
          setGame(
            game.at + 1 < game.rounds.length
              ? { ...game, at: game.at + 1 }
              : { phase: "done", rounds: game.rounds }
          )
        }
      />
    );

  if (game.phase === "done")
    return (
      <Summary
        rounds={game.rounds}
        onAgain={start}
        onSetup={() => setGame({ phase: "setup" })}
      />
    );

  // Tapping one movement while all are on narrows to it; tapping more adds
  // them; emptying the list, or filling it, goes back to all.
  const tap = (name: string) =>
    setPicked((prev) => {
      if (prev.length === 0) return [name];
      const next = prev.includes(name)
        ? prev.filter((m) => m !== name)
        : [...prev, name];
      return next.length === movements.length ? [] : next;
    });

  return (
    <section aria-label="Setup" className="max-w-3xl">
      <div className="flex items-center gap-3">
        <h2 className="text-sm text-secondary">questions</h2>
        <div className="flex gap-1">
          {LENGTHS.map((n) => (
            <Chip key={n} pressed={length === n} onClick={() => setLength(n)}>
              {n}
            </Chip>
          ))}
        </div>
      </div>

      <div className="mt-8 flex items-baseline gap-4">
        <h2 className="text-sm text-secondary">movements</h2>
        <Button
          size="inline"
          aria-pressed={all}
          onClick={() => setPicked([])}
          className={cx("text-sm text-primary", !all && "opacity-40")}
        >
          all
        </Button>
      </div>
      <ul
        aria-label="Movements"
        className="art-quiz-names mt-2 columns-2 gap-x-8 md:columns-3"
      >
        {movements.map((movement) => (
          <li key={movement.name} className="break-inside-avoid">
            <Button
              size="inline"
              aria-pressed={on(movement.name)}
              onClick={() => tap(movement.name)}
              className={cx(
                "text-sm text-primary",
                !on(movement.name) && "opacity-35 hover:opacity-70"
              )}
            >
              {movement.name.toLowerCase()}
            </Button>
          </li>
        ))}
      </ul>

      <p className="mt-8 text-xs text-muted tabular-nums">
        {pool.length < length ? (
          <>
            {pool.length} works here, so the quiz is all {pool.length}
          </>
        ) : (
          <>{pool.length} works to draw from</>
        )}
      </p>

      <Button variant="solid" className="mt-4" onClick={start}>
        start
      </Button>
    </section>
  );
}

/** A work wider than it is tall, shown at a usable height in a frame that
 * pans: drag with a mouse, swipe on touch, or scroll. It opens at
 * the end a reader starts from, and a fade marks each edge with more to see. */
function Pan({ work }: { work: ArtWork }) {
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number } | null>(null);
  const touched = useRef(false);
  const [more, setMore] = useState({ before: false, after: false });
  const rtl = readsRightToLeft(work);

  const measure = () => {
    const el = frame.current;
    if (!el) return;
    const room = el.scrollWidth - el.clientWidth;
    const before = el.scrollLeft > 2;
    const after = el.scrollLeft < room - 2;
    setMore((prev) =>
      prev.before === before && prev.after === after ? prev : { before, after }
    );
  };

  /** Opens past the inscription: where the painting starts if known, else
   * the middle. A left-to-right work opens at its left edge. */
  const home = () => {
    const el = frame.current;
    if (!el) return;
    const room = el.scrollWidth - el.clientWidth;
    const start = PAN_START[work.id];
    if (!rtl) el.scrollLeft = 0;
    else if (start === undefined) el.scrollLeft = room / 2;
    else
      el.scrollLeft = Math.max(
        0,
        Math.min(room, el.scrollWidth * (1 - start) - el.clientWidth)
      );
    measure();
  };

  useLayoutEffect(home, [work.id, rtl]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    touched.current = true;
    if (event.pointerType !== "mouse" || !frame.current) return;
    drag.current = { x: event.clientX, left: frame.current.scrollLeft };
    frame.current.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current || !frame.current) return;
    frame.current.scrollLeft =
      drag.current.left - (event.clientX - drag.current.x);
  };

  return (
    <div
      ref={frame}
      role="region"
      aria-label="Work"
      onScroll={measure}
      onWheel={() => (touched.current = true)}
      onTouchStart={() => (touched.current = true)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      data-art-quiz-pan
      data-before={more.before || undefined}
      data-after={more.after || undefined}
      className="art-quiz-pan art-quiz-wide"
    >
      <Image
        src={work.image}
        alt="The work to name"
        width={Math.round(work.ratio * 1000)}
        height={1000}
        unoptimized
        priority
        draggable={false}
        referrerPolicy="no-referrer"
        onLoad={() => (touched.current ? measure() : home())}
        className="h-full w-auto max-w-none select-none"
        data-art-quiz-image
      />
    </div>
  );
}

function Play({
  round,
  upcoming,
  index,
  total,
  choices,
  onSetup,
  onUpdate,
  onNext,
}: {
  round: Round;
  upcoming: ArtWork | undefined;
  index: number;
  total: number;
  choices: Artist[];
  onSetup: () => void;
  onUpdate: (round: Round) => void;
  onNext: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [active, setActive] = useState(0);
  const [unclear, setUnclear] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const { work, misses, outcome } = round;
  const open = outcome === "open";
  const wide = isWide(work);
  const left = choices.filter((a) => !misses.includes(a.name));
  const matches = suggest(typed, left).slice(0, SUGGESTIONS);
  const showList = choices.length <= LIST_LIMIT;

  const guess = (artist: Artist) => {
    if (!open || misses.includes(artist.name)) return;
    if (artist.name === work.artist) onUpdate({ ...round, outcome: "solved" });
    else onUpdate({ ...round, misses: [...misses, artist.name] });
    setTyped("");
    setActive(0);
    input.current?.focus();
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!matches.length) return;
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + matches.length) % matches.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const artist = matches[active] ?? resolve(typed, left);
      setUnclear(!artist);
      if (artist) guess(artist);
    } else if (event.key === "Escape") {
      setTyped("");
    }
  };

  useEffect(() => {
    if (!open) next.current?.focus();
    else if (matchMedia("(pointer: fine)").matches) input.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!upcoming) return;
    const preload = new window.Image();
    preload.referrerPolicy = "no-referrer";
    preload.src = upcoming.image;
  }, [upcoming]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === "n" && !open) onNext();
      if (event.key === "s" && open)
        onUpdate({ ...round, outcome: "revealed" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, round, onNext, onUpdate]);

  const expanded = open && matches.length > 0;

  return (
    <section
      aria-label="Question"
      className={cx("flex flex-col gap-8", !wide && "lg:flex-row lg:gap-12")}
    >
      <div className={cx("min-w-0", !wide && "lg:max-w-[calc(100%-23rem)]")}>
        <Button size="inline" onClick={onSetup} className="mb-2">
          ← setup
        </Button>
        {wide ? (
          <Pan work={work} />
        ) : (
          /* Hotlinked from the museum's CDN or Wikimedia Commons. The AIC's
             firewall turns away localhost and vercel.app referrers, so send
             none. The image is its own box, so the answers sit right beside
             it, and a hanging scroll fits the screen's height. */
          <Image
            src={work.image}
            alt={open ? "The work to name" : `${work.title}, by ${work.artist}`}
            width={Math.round(work.ratio * 1000)}
            height={1000}
            unoptimized
            priority
            referrerPolicy="no-referrer"
            className="art-quiz-work size-auto max-w-full"
            data-art-quiz-image
          />
        )}
      </div>

      <div
        className={cx(
          "w-full max-w-md",
          !wide && "lg:w-80 lg:shrink-0 lg:pt-14"
        )}
      >
        <p className="text-xs text-muted tabular-nums">
          {index + 1} of {total}
        </p>

        {open ? (
          <>
            <div className="relative mt-3">
              <label>
                <span className="mb-2 block text-sm text-secondary">
                  who made this?
                </span>
                <input
                  ref={input}
                  role="combobox"
                  aria-label="artist"
                  aria-expanded={expanded}
                  aria-controls={listId}
                  aria-autocomplete="list"
                  aria-activedescendant={
                    expanded ? `${listId}-${active}` : undefined
                  }
                  value={typed}
                  onChange={(e) => {
                    setTyped(e.target.value);
                    setActive(0);
                    setUnclear(false);
                  }}
                  onKeyDown={onKeyDown}
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={unclear}
                  className="min-h-11 w-full rounded-xs border border-line bg-transparent px-3 text-base text-primary focus-visible:border-accent focus-visible:outline-none aria-invalid:border-danger sm:pointer-fine:min-h-9 sm:pointer-fine:text-sm"
                />
              </label>
              <div
                id={listId}
                role="listbox"
                aria-label="Matching artists"
                className={cx("mt-1", !expanded && "hidden")}
              >
                {matches.map((artist, i) => (
                  <div
                    key={artist.name}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => guess(artist)}
                    className={cx(
                      "cursor-pointer px-3 py-1.5 text-sm",
                      i === active
                        ? "text-accent underline decoration-accent underline-offset-4"
                        : "text-primary"
                    )}
                  >
                    {artist.name}
                  </div>
                ))}
              </div>
            </div>
            {showList ? (
              <ul
                aria-label="Artists"
                className="art-quiz-names mt-3 columns-2 gap-x-4 sm:columns-3 lg:columns-2"
              >
                {choices.map((artist) => {
                  const missed = misses.includes(artist.name);
                  return (
                    <li key={artist.name} className="break-inside-avoid">
                      <Button
                        size="inline"
                        tone={missed ? "danger" : "default"}
                        disabled={missed}
                        onClick={() => guess(artist)}
                        className={cx(
                          "justify-start text-left text-sm",
                          missed
                            ? "line-through disabled:opacity-80"
                            : "text-primary hover:text-accent"
                        )}
                      >
                        {artist.name}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              misses.length > 0 && (
                <ul
                  aria-label="Wrong guesses"
                  className="mt-3 text-sm text-danger"
                >
                  {misses.map((name) => (
                    <li key={name} className="line-through">
                      {name}
                    </li>
                  ))}
                </ul>
              )
            )}
            {misses.length > 0 && (
              <Button
                size="inline"
                className="mt-4 text-sm underline decoration-line underline-offset-4 hover:decoration-accent"
                onClick={() => onUpdate({ ...round, outcome: "revealed" })}
              >
                show answer
              </Button>
            )}
          </>
        ) : (
          <div className="mt-3" role="status" aria-label="Answer">
            {outcome === "solved" && (
              <p className="text-sm text-success">
                {misses.length === 0
                  ? "right"
                  : `right, on try ${misses.length + 1}`}
              </p>
            )}
            <p className="mt-1 text-2xl text-primary">{work.artist}</p>
            <p className="mt-3 text-sm text-secondary">{work.title}</p>
            <p className="text-sm text-muted">
              {[work.date, work.collection].filter(Boolean).join(", ")}
            </p>
            <a
              href={work.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="focus-ring mt-3 inline-block text-xs text-link underline decoration-line underline-offset-4 hover:decoration-accent"
            >
              image: {SOURCE_LABEL[work.source]}
            </a>
            {misses.length > 0 && (
              <p className="mt-6 text-xs text-muted">
                you said {misses.join(", ")}
              </p>
            )}
            <Button
              ref={next}
              variant="outline"
              className="mt-8"
              onClick={onNext}
              aria-keyshortcuts="n"
            >
              {index + 1 < total ? "next" : "finish"}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

/** The end screen lays works out in justified rows, the way a photo
 * archive does: every image in a row shares one height and its caption starts
 * at its left edge. Extreme shapes are clamped and cropped from the end a
 * reader starts at, so a handscroll is a strip, not a sliver. */
const ROW_RATIO = { min: 0.6, max: 2.4 };

function rowRatio(work: ArtWork) {
  return Math.min(ROW_RATIO.max, Math.max(ROW_RATIO.min, work.ratio));
}

type Row = { items: Round[]; sum: number; full: boolean };

/** Greedy justification: fill a row until its shared height drops to the
 * target, closing it at whichever break lands nearer the target. The last row
 * keeps the target height and sits left, like a paragraph's last line. */
function justify(rounds: Round[], width: number, target: number, gap: number) {
  const rows: Row[] = [];
  let row: Round[] = [];
  let sum = 0;
  const height = (n: number, s: number) => (width - gap * (n - 1)) / s;
  for (const round of rounds) {
    const r = rowRatio(round.work);
    const h = height(row.length + 1, sum + r);
    if (h > target) {
      row.push(round);
      sum += r;
      continue;
    }
    const before = row.length > 0 ? height(row.length, sum) : Infinity;
    if (before / target < target / h) {
      rows.push({ items: row, sum, full: true });
      row = [round];
      sum = r;
    } else {
      rows.push({ items: [...row, round], sum: sum + r, full: true });
      row = [];
      sum = 0;
    }
  }
  if (row.length > 0) rows.push({ items: row, sum, full: false });
  return rows;
}

/** Commons' standard rendition widths. */
const TILE_WIDTHS = [1280, 1920, 3840];
const COMMONS_ORIGINAL =
  /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/([0-9a-f])\/([0-9a-f]{2})\/([^/]+)$/;

/** A handscroll is served as its full original so it can be read at height;
 * a tile only needs a strip of it, so ask Commons for a smaller rendition. */
function tileImage(work: ArtWork) {
  const match = COMMONS_ORIGINAL.exec(work.image);
  const width =
    TILE_WIDTHS.find((w) => w >= work.ratio * 420) ?? TILE_WIDTHS.at(-1);
  if (!match) return work.image;
  const [, a, ab, name] = match;
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${a}/${ab}/${name}/${width}px-${name}`;
}

function Tile({ round, width }: { round: Round; width: string }) {
  const { work, misses, outcome } = round;
  const ratio = rowRatio(work);
  const position =
    work.ratio < ROW_RATIO.min
      ? "object-top"
      : work.ratio > ROW_RATIO.max
        ? readsRightToLeft(work)
          ? "object-right"
          : "object-left"
        : "object-center";
  const firstTry = outcome === "solved" && misses.length === 0;
  return (
    <li className="min-w-0" style={{ width }}>
      <a
        href={work.sourceUrl}
        target="_blank"
        rel="noreferrer"
        className="focus-ring group block"
      >
        <span
          className="relative block bg-line/30"
          style={{ aspectRatio: ratio }}
        >
          <Image
            src={tileImage(work)}
            alt={work.title}
            fill
            unoptimized
            referrerPolicy="no-referrer"
            className={cx("object-cover", position)}
          />
        </span>
        <span className="mt-2 block truncate text-sm text-primary group-hover:text-accent">
          {work.artist}
        </span>
        <span className="block truncate text-xs text-muted">{work.title}</span>
      </a>
      {!firstTry && (
        <span className="block truncate text-xs text-danger">
          {misses[0] === undefined ? "shown" : `you said ${misses[0]}`}
        </span>
      )}
    </li>
  );
}

function Summary({
  rounds,
  onAgain,
  onSetup,
}: {
  rounds: Round[];
  onAgain: () => void;
  onSetup: () => void;
}) {
  const list = useRef<HTMLOListElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.floor(entry!.contentRect.width))
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const gap = width < 640 ? 16 : 24;
  const target = width < 640 ? 150 : width < 900 ? 170 : 210;
  const right = rounds.filter(
    (r) => r.outcome === "solved" && r.misses.length === 0
  ).length;
  return (
    <section aria-label="Score">
      <p
        className="text-primary tabular-nums"
        aria-label={`${right} of ${rounds.length} right`}
      >
        <span className="text-5xl">{right}</span>
        <span className="text-2xl text-muted"> / {rounds.length}</span>
      </p>
      <p className="mt-1 text-sm text-secondary">named on the first try</p>
      <div className="mt-6 flex items-center gap-6">
        <Button variant="outline" onClick={onAgain}>
          again
        </Button>
        <Button size="inline" className="text-sm" onClick={onSetup}>
          setup
        </Button>
      </div>
      <ol
        ref={list}
        aria-label="Works"
        className="mt-12 flex flex-wrap gap-y-8"
        style={{ columnGap: gap }}
      >
        {width > 0 &&
          justify(rounds, width, target, gap).flatMap((row) =>
            row.items.map((round) => (
              <Tile
                key={round.work.id}
                round={round}
                width={
                  row.full
                    ? `calc((100% - ${(row.items.length - 1) * gap + 1}px) * ${rowRatio(round.work) / row.sum})`
                    : `${rowRatio(round.work) * target}px`
                }
              />
            ))
          )}
      </ol>
    </section>
  );
}
