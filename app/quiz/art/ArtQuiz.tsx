"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import Image from "next/image";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { cx } from "@/components/ui/cx";
import type { ArtSource, ArtWork } from "@/config/artQuiz";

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
  const [chosen, setChosen] = useState(
    () => new Set(movements.map((m) => m.name))
  );
  const [game, setGame] = useState<Game>({ phase: "setup" });

  const pool = works.filter((w) => chosen.has(w.movement));
  const choices = artists.filter((a) => chosen.has(a.movement));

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

  const toggle = (name: string) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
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

      <div className="mt-8 flex items-center gap-3">
        <h2 className="text-sm text-secondary">movements</h2>
        <Button
          size="inline"
          onClick={() => setChosen(new Set(movements.map((m) => m.name)))}
        >
          all
        </Button>
        <Button size="inline" onClick={() => setChosen(new Set())}>
          none
        </Button>
      </div>
      <ul
        aria-label="Movements"
        className="art-quiz-names mt-2 columns-1 gap-x-8 sm:columns-2 md:columns-3"
      >
        {movements.map((movement) => {
          const on = chosen.has(movement.name);
          return (
            <li key={movement.name} className="break-inside-avoid">
              <Button
                size="inline"
                aria-pressed={on}
                onClick={() => toggle(movement.name)}
                className={cx(
                  "text-sm",
                  on ? "text-primary" : "text-muted line-through"
                )}
              >
                {movement.name.toLowerCase()}
              </Button>
            </li>
          );
        })}
      </ul>

      <div className="mt-10 flex items-center gap-4">
        <Button variant="solid" disabled={choices.length < 2} onClick={start}>
          start
        </Button>
        <p className="text-xs text-muted">
          {pool.length} works by {choices.length} artists
        </p>
      </div>
    </section>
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
      className="grid gap-8 lg:grid-cols-5 lg:gap-12"
    >
      <div className="lg:col-span-3">
        <Button size="inline" onClick={onSetup} className="mb-2">
          ← setup
        </Button>
        <a
          href={open ? undefined : work.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="art-quiz-frame focus-ring relative block"
        >
          {/* Hotlinked from the museum's CDN or Wikimedia Commons. The AIC's
              firewall turns away localhost and vercel.app referrers, so send
              none. */}
          <Image
            src={work.image}
            alt={open ? "The work to name" : `${work.title}, by ${work.artist}`}
            fill
            unoptimized
            priority
            referrerPolicy="no-referrer"
            className="object-contain lg:object-left-top"
            data-art-quiz-image
          />
        </a>
      </div>

      <div className="lg:col-span-2 lg:pt-14">
        <p className="text-xs text-muted tabular-nums">
          {index + 1} of {total}
        </p>
        <h2 className="mt-2 text-xl text-primary">who made this?</h2>

        {open ? (
          <>
            <div className="relative mt-4">
              <label>
                <span className="sr-only">artist</span>
                <input
                  ref={input}
                  role="combobox"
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
                className="art-quiz-names mt-3 columns-2 gap-x-4 sm:columns-3 lg:columns-2 xl:columns-3"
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
                          "text-sm",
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
                tone="danger"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => onUpdate({ ...round, outcome: "revealed" })}
              >
                show answer
              </Button>
            )}
          </>
        ) : (
          <div className="mt-4" role="status" aria-label="Answer">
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

function Summary({
  rounds,
  onAgain,
  onSetup,
}: {
  rounds: Round[];
  onAgain: () => void;
  onSetup: () => void;
}) {
  const firstTry = (r: Round) =>
    r.outcome === "solved" && r.misses.length === 0;
  const right = rounds.filter(firstTry).length;
  return (
    <section aria-label="Score">
      <p className="text-2xl text-primary tabular-nums">
        {right} of {rounds.length}
      </p>
      <div className="mt-4 flex gap-3">
        <Button variant="outline" onClick={onAgain}>
          again
        </Button>
        <Button onClick={onSetup}>change movements</Button>
      </div>
      <ol className="mt-12 grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
        {rounds.map((round) => (
          <li key={round.work.id}>
            <a
              href={round.work.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="focus-ring group block"
            >
              <span className="relative block aspect-square">
                <Image
                  src={round.work.image}
                  alt={round.work.title}
                  fill
                  unoptimized
                  referrerPolicy="no-referrer"
                  className="object-contain object-bottom"
                />
              </span>
              <span className="mt-2 block text-sm text-primary group-hover:text-accent">
                {round.work.artist}
              </span>
              <span className="block text-xs text-muted">
                {round.work.title}
              </span>
            </a>
            {!firstTry(round) && (
              <span className="block text-xs text-danger">
                {round.misses[0] === undefined
                  ? "shown"
                  : `you said ${round.misses[0]}`}
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
