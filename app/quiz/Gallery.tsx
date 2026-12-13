"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { ItemPlacard } from "./ItemPlacard";
import {
  fold,
  justify,
  QuizDeckSchema,
  readsRightToLeft,
  ROW_RATIO,
  rowRatio,
  type QuizGroup,
  type QuizItem,
} from "./quiz";
import { cue } from "./sound";

const PAGE_SIZE = 60;

export function Gallery({
  dataUrl,
  groups,
  groupLabel,
  itemNoun,
  answerNoun,
  searchPlaceholder,
}: {
  dataUrl: string;
  groups: QuizGroup[];
  groupLabel: string;
  itemNoun: string;
  answerNoun: string;
  searchPlaceholder: string;
}) {
  const [items, setItems] = useState<QuizItem[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [inspectIndex, setInspectIndex] = useState<number | null>(null);
  const [inspectOverride, setInspectOverride] = useState<QuizItem | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    let active = true;
    fetch(dataUrl)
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
  }, [dataUrl]);

  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const q = fold(query);
  const filtered = items
    ? items.filter((item) => {
        if (picked && item.group !== picked) return false;
        if (!q) return true;
        return (
          fold(item.answer).includes(q) ||
          fold(item.title).includes(q) ||
          fold(item.group).includes(q)
        );
      })
    : [];
  const shown = filtered.slice(0, visible);
  const answerCount = new Set(filtered.map((item) => item.answer)).size;

  const gap = width < 640 ? 16 : 24;
  const target = width < 640 ? 150 : width < 900 ? 170 : 210;

  const activeItem =
    inspectOverride ??
    (inspectIndex !== null ? filtered[inspectIndex] : undefined);
  const related =
    activeItem && items
      ? items
          .filter(
            (other) =>
              other.answer === activeItem.answer && other.id !== activeItem.id
          )
          .slice(0, 8)
      : [];

  return (
    <section aria-label="Gallery">
      <div className="max-w-3xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisible(PAGE_SIZE);
            }}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            spellCheck={false}
            className="min-h-11 w-full max-w-sm rounded-xs border border-line bg-transparent px-3 text-base text-primary placeholder:text-muted focus-visible:border-accent focus-visible:outline-none sm:pointer-fine:min-h-9 sm:pointer-fine:text-sm"
          />
          <p className="text-xs text-muted tabular-nums">
            {loadError
              ? "could not load gallery"
              : items
                ? `${filtered.length} ${itemNoun} · ${answerCount} ${answerNoun}`
                : "loading…"}
          </p>
        </div>

        {groups.length > 1 && (
          <div className="mt-6">
            <div className="flex items-baseline gap-4">
              <h2 className="text-sm text-secondary">{groupLabel}</h2>
              <Button
                size="inline"
                aria-pressed={picked === null}
                onClick={() => {
                  cue("tick");
                  setPicked(null);
                  setVisible(PAGE_SIZE);
                }}
                className={cx(
                  "text-sm text-primary",
                  picked !== null && "opacity-40"
                )}
              >
                all
              </Button>
            </div>
            <ul
              aria-label={groupLabel}
              className="quiz-names mt-2 columns-2 gap-x-8 md:columns-3"
            >
              {groups.map((group) => {
                const selected = picked === null || picked === group.name;
                return (
                  <li key={group.name} className="break-inside-avoid">
                    <Button
                      size="inline"
                      aria-pressed={selected}
                      onClick={() => {
                        cue("tick");
                        setPicked((prev) =>
                          prev === group.name ? null : group.name
                        );
                        setVisible(PAGE_SIZE);
                      }}
                      className={cx(
                        "text-sm text-primary",
                        !selected && "opacity-35 hover:opacity-70"
                      )}
                    >
                      {group.name.toLowerCase()}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <ol
        ref={list}
        aria-label="Gallery works"
        className="mt-10 flex flex-wrap gap-y-8"
        style={{ columnGap: gap }}
      >
        {width > 0 &&
          justify(shown, (item) => rowRatio(item), width, target, gap).flatMap(
            (row) =>
              row.items.map((item) => {
                const ratio = rowRatio(item);
                const position =
                  item.ratio < ROW_RATIO.min
                    ? "object-top"
                    : item.ratio > ROW_RATIO.max
                      ? readsRightToLeft(item)
                        ? "object-right"
                        : "object-left"
                      : "object-center";
                const itemWidth = row.full
                  ? `calc((100% - ${(row.items.length - 1) * gap + 1}px) * ${ratio / row.sum})`
                  : `${ratio * target}px`;

                return (
                  <li
                    key={item.id}
                    className="min-w-0"
                    style={{ width: itemWidth }}
                  >
                    <Button
                      size="inline"
                      onClick={() => {
                        cue("page");
                        setInspectOverride(null);
                        setInspectIndex(filtered.indexOf(item));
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
                      <span className="block truncate text-xs text-muted">
                        {item.title}
                      </span>
                    </Button>
                  </li>
                );
              })
          )}
      </ol>

      {filtered.length > visible && (
        <div className="mt-12">
          <Button
            variant="outline"
            onClick={() => {
              cue("page");
              setVisible((v) => v + PAGE_SIZE);
            }}
          >
            load more ({filtered.length - visible} left)
          </Button>
        </div>
      )}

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
            inspectIndex < filtered.length - 1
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
