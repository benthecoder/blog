"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { ItemPlacard } from "./ItemPlacard";
import {
  justify,
  readsRightToLeft,
  ROW_RATIO,
  rowRatio,
  type QuizItem,
  type Round,
} from "./quiz";
import { cue } from "./sound";

function Tile({
  round,
  width,
  onOpen,
}: {
  round: Round;
  width: string;
  onOpen: () => void;
}) {
  const { item, misses, outcome } = round;
  const ratio = rowRatio(item);
  const position =
    item.ratio < ROW_RATIO.min
      ? "object-top"
      : item.ratio > ROW_RATIO.max
        ? readsRightToLeft(item)
          ? "object-right"
          : "object-left"
        : "object-center";
  const firstTry = outcome === "solved" && misses.length === 0;

  return (
    <li className="min-w-0" style={{ width }}>
      <Button
        size="inline"
        onClick={() => {
          cue("page");
          onOpen();
        }}
        className="group flex w-full flex-col items-stretch justify-start gap-0 border-0 text-left"
      >
        <span
          className="relative block bg-line/30"
          style={{ aspectRatio: ratio }}
        >
          <Image
            src={item.tile ?? item.image}
            alt={item.title}
            fill
            unoptimized
            referrerPolicy="no-referrer"
            className={cx("object-cover", position)}
          />
        </span>
        <span className="mt-2 block truncate text-sm text-primary group-hover:text-accent">
          {item.answer}
        </span>
        <span className="block truncate text-xs text-muted">{item.title}</span>
      </Button>
      {!firstTry && (
        <span className="block truncate text-xs text-danger">
          {misses[0] === undefined ? "shown" : `you said ${misses[0]}`}
        </span>
      )}
    </li>
  );
}

/** The end screen lays items out in justified rows: every image in a row
 * shares one height and its caption starts at its left edge. */
export function SummaryGrid({
  rounds,
  allItems = [],
  onAgain,
  onSetup,
}: {
  rounds: Round[];
  allItems?: QuizItem[];
  onAgain: () => void;
  onSetup: () => void;
}) {
  const list = useRef<HTMLOListElement>(null);
  const [width, setWidth] = useState(0);
  const [inspectIndex, setInspectIndex] = useState<number | null>(null);
  const [inspectOverride, setInspectOverride] = useState<QuizItem | null>(null);

  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const gap = width < 640 ? 16 : 24;
  const target = width < 640 ? 150 : width < 900 ? 170 : 210;
  const right = rounds.filter(
    (r) => r.outcome === "solved" && r.misses.length === 0
  ).length;

  const activeItem =
    inspectOverride ??
    (inspectIndex !== null ? rounds[inspectIndex]?.item : undefined);
  const related = activeItem
    ? allItems
        .filter(
          (other) =>
            other.answer === activeItem.answer && other.id !== activeItem.id
        )
        .slice(0, 8)
    : [];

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
        aria-label="Items"
        className="mt-12 flex flex-wrap gap-y-8"
        style={{ columnGap: gap }}
      >
        {width > 0 &&
          justify(rounds, (r) => rowRatio(r.item), width, target, gap).flatMap(
            (row) =>
              row.items.map((round) => (
                <Tile
                  key={round.item.id}
                  round={round}
                  width={
                    row.full
                      ? `calc((100% - ${(row.items.length - 1) * gap + 1}px) * ${rowRatio(round.item) / row.sum})`
                      : `${rowRatio(round.item) * target}px`
                  }
                  onOpen={() => {
                    setInspectOverride(null);
                    setInspectIndex(rounds.indexOf(round));
                  }}
                />
              ))
          )}
      </ol>

      {activeItem && (
        <ItemPlacard
          item={activeItem}
          related={related}
          onSelect={(other) => setInspectOverride(other)}
          onPrev={
            inspectOverride === null &&
            inspectIndex !== null &&
            inspectIndex > 0
              ? () => setInspectIndex(inspectIndex - 1)
              : undefined
          }
          onNext={
            inspectOverride === null &&
            inspectIndex !== null &&
            inspectIndex < rounds.length - 1
              ? () => setInspectIndex(inspectIndex + 1)
              : undefined
          }
          onClose={() => {
            setInspectIndex(null);
            setInspectOverride(null);
          }}
        />
      )}
    </section>
  );
}
