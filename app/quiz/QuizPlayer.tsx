"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { cx } from "@/components/ui/cx";
import { PlayRound } from "./PlayRound";
import { SummaryGrid } from "./SummaryGrid";
import {
  deal,
  deriveChoices,
  QuizDeckSchema,
  type Game,
  type QuizConfig,
  type QuizItem,
} from "./quiz";
import { cue } from "./sound";

const DEFAULT_LENGTHS = [10, 25, 50] as const;

export function Quiz({ config }: { config: QuizConfig }) {
  const lengths = config.lengths ?? DEFAULT_LENGTHS;
  const [length, setLength] = useState<number>(lengths[0] ?? 10);
  // The groups to quiz on. Empty means all, so the filter is never empty.
  const [picked, setPicked] = useState<string[]>([]);
  const [items, setItems] = useState<QuizItem[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [game, setGame] = useState<Game>({ phase: "setup" });

  useEffect(() => {
    let active = true;
    fetch(config.dataUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((raw: unknown) => {
        const parsed = QuizDeckSchema.parse(raw);
        if (active) setItems(parsed);
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [config.dataUrl]);

  const all = picked.length === 0;
  const on = (group: string) => all || picked.includes(group);
  const activeGroups = config.groups.filter((g) => on(g.name));
  const poolCount = activeGroups.reduce((sum, g) => sum + g.count, 0);
  const pool = items ? items.filter((item) => on(item.group)) : [];
  const choices = deriveChoices(pool);
  const answerCount = items
    ? choices.length
    : activeGroups.reduce((sum, g) => sum + g.answers, 0);

  const start = () => {
    if (!items || pool.length === 0) return;
    cue("page");
    setGame({ phase: "playing", rounds: deal(pool, length), at: 0 });
  };

  const round = game.phase === "playing" ? game.rounds[game.at] : undefined;
  if (game.phase === "playing" && round)
    return (
      <PlayRound
        key={game.at}
        round={round}
        upcoming={game.rounds[game.at + 1]?.item}
        index={game.at}
        total={game.rounds.length}
        choices={choices}
        prompt={config.prompt}
        answerLabel={config.answerLabel}
        onSetup={() => setGame({ phase: "setup" })}
        onUpdate={(nextRound) => {
          const rounds = game.rounds.with(game.at, nextRound);
          setGame({ ...game, rounds });
        }}
        onNext={() => {
          if (game.at + 1 < game.rounds.length) {
            setGame({ ...game, at: game.at + 1 });
          } else {
            const firstTry = game.rounds.filter(
              (r) => r.outcome === "solved" && r.misses.length === 0
            ).length;
            cue(firstTry / game.rounds.length >= 0.8 ? "sparkle" : "chime");
            setGame({ phase: "done", rounds: game.rounds });
          }
        }}
      />
    );

  if (game.phase === "done")
    return (
      <SummaryGrid
        rounds={game.rounds}
        allItems={items ?? []}
        onAgain={start}
        onSetup={() => setGame({ phase: "setup" })}
      />
    );

  // Tapping one group while all are on narrows to it; tapping more adds
  // them; emptying the list, or filling it, goes back to all.
  const tap = (name: string) => {
    cue("tick");
    setPicked((prev) => {
      if (prev.length === 0) return [name];
      const next = prev.includes(name)
        ? prev.filter((g) => g !== name)
        : [...prev, name];
      return next.length === config.groups.length ? [] : next;
    });
  };

  return (
    <section aria-label="Setup" className="max-w-3xl">
      <div className="flex items-center gap-3">
        <h2 className="text-sm text-secondary">questions</h2>
        <div className="flex gap-1">
          {lengths.map((n) => (
            <Chip
              key={n}
              pressed={length === n}
              onClick={() => {
                cue("tick");
                setLength(n);
              }}
            >
              {n}
            </Chip>
          ))}
        </div>
      </div>

      {config.groups.length > 1 && (
        <>
          <div className="mt-8 flex items-baseline gap-4">
            <h2 className="text-sm text-secondary">{config.groupLabel}</h2>
            <Button
              size="inline"
              aria-pressed={all}
              onClick={() => {
                cue("tick");
                setPicked([]);
              }}
              className={cx("text-sm text-primary", !all && "opacity-40")}
            >
              all
            </Button>
          </div>
          <ul
            aria-label={config.groupLabel}
            className="quiz-names mt-2 columns-2 gap-x-8 md:columns-3"
          >
            {config.groups.map((group) => (
              <li key={group.name} className="break-inside-avoid">
                <Button
                  size="inline"
                  aria-pressed={on(group.name)}
                  onClick={() => tap(group.name)}
                  className={cx(
                    "text-sm text-primary",
                    !on(group.name) && "opacity-35 hover:opacity-70"
                  )}
                >
                  {group.name.toLowerCase()}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="mt-8 text-xs text-muted tabular-nums">
        {loadError ? (
          "could not load quiz data"
        ) : poolCount < length ? (
          <>
            {poolCount} {config.itemNoun} here, so the quiz is all {poolCount} ·{" "}
            {answerCount} {config.answerNoun}
          </>
        ) : (
          <>
            {poolCount} {config.itemNoun} to draw from · {answerCount}{" "}
            {config.answerNoun}
          </>
        )}
      </p>

      <Button
        variant="solid"
        className="mt-4"
        disabled={!items || pool.length === 0}
        onClick={start}
      >
        start
      </Button>
    </section>
  );
}
