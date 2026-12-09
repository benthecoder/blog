"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { cx } from "@/components/ui/cx";
import type { ArtWork } from "@/config/artQuiz";

type Artist = { name: string; short: string };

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

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]+/g, " ")
    .trim();

/** The artist a typed answer means, or null when it names none or several. */
function resolve(typed: string, artists: Artist[]): Artist | null {
  const q = fold(typed);
  if (!q) return null;
  const exact = artists.find((a) => fold(a.short) === q || fold(a.name) === q);
  if (exact) return exact;
  const loose = artists.filter(
    (a) => fold(a.short).startsWith(q) || fold(a.name).split(" ").includes(q)
  );
  return loose.length === 1 ? (loose[0] ?? null) : null;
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
  works,
}: {
  artists: Artist[];
  works: ArtWork[];
}) {
  const [length, setLength] = useState<number>(LENGTHS[0]);
  const [chosen, setChosen] = useState(
    () => new Set(artists.map((a) => a.name))
  );
  const [game, setGame] = useState<Game>({ phase: "setup" });

  const pool = works.filter((w) => chosen.has(w.artist));
  const choices = artists.filter((a) => chosen.has(a.name));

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
        artists={artists}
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
        <h2 className="text-sm text-secondary">artists</h2>
        <Button
          size="inline"
          onClick={() => setChosen(new Set(artists.map((a) => a.name)))}
        >
          all
        </Button>
        <Button size="inline" onClick={() => setChosen(new Set())}>
          none
        </Button>
      </div>
      <ul className="art-quiz-names mt-2 columns-2 gap-x-6 sm:columns-3 md:columns-4">
        {artists.map((artist) => (
          <li key={artist.name} className="break-inside-avoid">
            <Button
              size="inline"
              aria-pressed={chosen.has(artist.name)}
              onClick={() => toggle(artist.name)}
              className={cx(
                "text-sm",
                chosen.has(artist.name)
                  ? "text-primary"
                  : "text-muted line-through"
              )}
            >
              {artist.short}
            </Button>
          </li>
        ))}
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
  const [unclear, setUnclear] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const { work, misses, outcome } = round;
  const open = outcome === "open";

  const guess = (artist: Artist) => {
    if (!open || misses.includes(artist.name)) return;
    if (artist.name === work.artist) onUpdate({ ...round, outcome: "solved" });
    else onUpdate({ ...round, misses: [...misses, artist.name] });
    setTyped("");
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const artist = resolve(typed, choices);
    setUnclear(!artist);
    if (artist) guess(artist);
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

  const shortOf = (name: string) =>
    choices.find((a) => a.name === name)?.short ?? name;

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
          href={open ? undefined : work.url}
          target="_blank"
          rel="noreferrer"
          className="art-quiz-frame focus-ring relative block"
        >
          {/* Served straight from the museum's IIIF server or CDN. The AIC's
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
            <form onSubmit={submit} className="mt-4 flex gap-2">
              <label className="flex-1">
                <span className="sr-only">artist</span>
                <input
                  ref={input}
                  value={typed}
                  onChange={(e) => {
                    setTyped(e.target.value);
                    setUnclear(false);
                  }}
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={unclear}
                  className="min-h-11 w-full rounded-xs border border-line bg-transparent px-3 text-base text-primary focus-visible:border-accent focus-visible:outline-none aria-invalid:border-danger sm:pointer-fine:min-h-9 sm:pointer-fine:text-sm"
                />
              </label>
              <Button type="submit" variant="outline" size="sm">
                answer
              </Button>
            </form>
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
                      {artist.short}
                    </Button>
                  </li>
                );
              })}
            </ul>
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
            <p className="text-sm text-muted">{work.date}</p>
            <a
              href={work.url}
              target="_blank"
              rel="noreferrer"
              className="focus-ring mt-3 inline-block text-xs text-link underline decoration-line underline-offset-4 hover:decoration-accent"
            >
              {work.museum}
            </a>
            {misses.length > 0 && (
              <p className="mt-6 text-xs text-muted">
                you said {misses.map(shortOf).join(", ")}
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
  artists,
  onAgain,
  onSetup,
}: {
  rounds: Round[];
  artists: Artist[];
  onAgain: () => void;
  onSetup: () => void;
}) {
  const firstTry = (r: Round) =>
    r.outcome === "solved" && r.misses.length === 0;
  const right = rounds.filter(firstTry).length;
  const shortOf = (name: string) =>
    artists.find((a) => a.name === name)?.short ?? name;
  return (
    <section aria-label="Score">
      <p className="text-2xl text-primary tabular-nums">
        {right} of {rounds.length}
      </p>
      <div className="mt-4 flex gap-3">
        <Button variant="outline" onClick={onAgain}>
          again
        </Button>
        <Button onClick={onSetup}>change artists</Button>
      </div>
      <ol className="mt-12 grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
        {rounds.map((round) => (
          <li key={round.work.id}>
            <a
              href={round.work.url}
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
                {shortOf(round.work.artist)}
              </span>
            </a>
            {!firstTry(round) && (
              <span className="block text-xs text-danger">
                {round.misses[0] === undefined
                  ? "shown"
                  : `you said ${shortOf(round.misses[0])}`}
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
