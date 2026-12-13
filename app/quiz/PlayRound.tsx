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
import { cx } from "@/components/ui/cx";
import { ItemPlacard } from "./ItemPlacard";
import { PanFrame } from "./PanFrame";
import {
  isWide,
  resolveAnswer,
  suggest,
  type QuizChoice,
  type QuizItem,
  type Round,
} from "./quiz";
import { cue } from "./sound";

/** Up to this many choices, the names stay on screen as a list to click. */
const LIST_LIMIT = 36;
const SUGGESTIONS = 8;

export function PlayRound({
  round,
  upcoming,
  index,
  total,
  choices,
  prompt,
  answerLabel,
  onSetup,
  onUpdate,
  onNext,
}: {
  round: Round;
  upcoming: QuizItem | undefined;
  index: number;
  total: number;
  choices: QuizChoice[];
  prompt: string;
  answerLabel: string;
  onSetup: () => void;
  onUpdate: (round: Round) => void;
  onNext: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [active, setActive] = useState(0);
  const [unclear, setUnclear] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const { item, misses, outcome } = round;
  const open = outcome === "open";
  const wide = isWide(item);
  const left = choices.filter((c) => !misses.includes(c.name));
  const matches = suggest(typed, left).slice(0, SUGGESTIONS);
  const showList = choices.length <= LIST_LIMIT;
  const details = [item.medium, item.dimensions].filter(Boolean).join(" · ");

  const guess = (choice: QuizChoice) => {
    if (!open || misses.includes(choice.name)) return;
    if (choice.name === item.answer) {
      cue("success");
      onUpdate({ ...round, outcome: "solved" });
    } else {
      cue("error");
      onUpdate({ ...round, misses: [...misses, choice.name] });
    }
    setTyped("");
    setActive(0);
    input.current?.focus();
  };

  const reveal = () => {
    if (!open) return;
    cue("droplet");
    onUpdate({ ...round, outcome: "revealed" });
  };

  const advance = () => {
    cue("page");
    onNext();
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!matches.length) return;
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + matches.length) % matches.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const choice = matches[active] ?? resolveAnswer(typed, left);
      setUnclear(!choice);
      if (choice) guess(choice);
      else if (typed.trim()) cue("error");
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
    if (zoomed) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === "n" && !open) {
        cue("page");
        onNext();
      }
      if (event.key === "s" && open) {
        cue("droplet");
        onUpdate({ ...round, outcome: "revealed" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, zoomed, round, onNext, onUpdate]);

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
          <PanFrame item={item} />
        ) : (
          <Button
            size="inline"
            onClick={() => setZoomed(true)}
            aria-label="Inspect full size"
            className="block cursor-zoom-in text-left"
          >
            <Image
              src={item.image}
              alt={
                open ? "The item to name" : `${item.title}, by ${item.answer}`
              }
              width={Math.round(item.ratio * 1000)}
              height={1000}
              unoptimized
              priority
              referrerPolicy="no-referrer"
              className="quiz-work size-auto max-w-full"
              data-quiz-image
            />
          </Button>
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
                  {prompt}
                </span>
                <input
                  ref={input}
                  role="combobox"
                  aria-label={answerLabel}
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
                aria-label="Matching choices"
                className={cx("mt-1", !expanded && "hidden")}
              >
                {matches.map((choice, i) => (
                  <div
                    key={choice.name}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => guess(choice)}
                    className={cx(
                      "cursor-pointer px-3 py-1.5 text-sm",
                      i === active
                        ? "text-accent underline decoration-accent underline-offset-4"
                        : "text-primary"
                    )}
                  >
                    {choice.name}
                  </div>
                ))}
              </div>
            </div>
            {showList ? (
              <ul
                aria-label="Choices"
                className="quiz-names mt-3 columns-2 gap-x-4 sm:columns-3 lg:columns-2"
              >
                {choices.map((choice) => {
                  const missed = misses.includes(choice.name);
                  return (
                    <li key={choice.name} className="break-inside-avoid">
                      <Button
                        size="inline"
                        tone={missed ? "danger" : "default"}
                        disabled={missed}
                        onClick={() => guess(choice)}
                        className={cx(
                          "justify-start text-left text-sm",
                          missed
                            ? "line-through disabled:opacity-80"
                            : "text-primary hover:text-accent"
                        )}
                      >
                        {choice.name}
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
            <div className="mt-4 flex items-baseline gap-4">
              <Button
                size="inline"
                className="text-sm text-muted underline decoration-line underline-offset-4 hover:text-primary hover:decoration-accent"
                onClick={reveal}
                aria-keyshortcuts="s"
              >
                show answer
              </Button>
              <span className="hidden text-xs text-muted sm:pointer-fine:inline">
                s to reveal
              </span>
            </div>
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
            <p className="mt-2 text-xs text-muted">
              {item.group.toLowerCase()}
            </p>
            <p className="mt-0.5 text-2xl text-primary">{item.answer}</p>
            <p className="mt-2 text-sm text-secondary">{item.title}</p>
            {item.meta && <p className="text-sm text-muted">{item.meta}</p>}
            {details && <p className="mt-1 text-xs text-muted">{details}</p>}
            {item.note && (
              <p className="mt-4 text-sm leading-relaxed text-primary">
                {item.note}
              </p>
            )}
            {item.sourceUrl && (
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="focus-ring mt-4 inline-block text-xs text-link underline decoration-line underline-offset-4 hover:decoration-accent"
              >
                {item.sourceLabel ? `image: ${item.sourceLabel}` : "source"}
              </a>
            )}
            {misses.length > 0 && (
              <p className="mt-5 text-xs text-muted">
                you said {misses.join(", ")}
              </p>
            )}
            <div className="mt-7 flex items-baseline gap-4">
              <Button
                ref={next}
                variant="outline"
                onClick={advance}
                aria-keyshortcuts="n"
              >
                {index + 1 < total ? "next" : "finish"}
              </Button>
              <span className="hidden text-xs text-muted sm:pointer-fine:inline">
                n for next
              </span>
            </div>
          </div>
        )}
      </div>

      {zoomed && (
        <ItemPlacard
          item={item}
          hideIdentity={open}
          onClose={() => setZoomed(false)}
        />
      )}
    </section>
  );
}
