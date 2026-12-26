"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { cx } from "@/components/ui/cx";
import { PanFrame } from "./PanFrame";
import { isWide, type QuizItem } from "./quiz";
import { cue } from "./sound";

type PlacardProps = {
  /** The work to show, or null while closed. */
  item: QuizItem | null;
  /** Keeps the dialog mounted while closed so it can fade out. */
  open: boolean;
  hideIdentity?: boolean;
  related?: QuizItem[];
  onSelect?: ((item: QuizItem) => void) | undefined;
  onPrev?: (() => void) | undefined;
  onNext?: (() => void) | undefined;
  onClose: () => void;
};

/** Whether two sets of placard props show the same thing. Callbacks are left
 * out: parents recreate them every render, and the shown copy is only read
 * while closed, when nothing in it can be clicked. */
function sameContent(a: PlacardProps, b: PlacardProps | null): boolean {
  return (
    b !== null &&
    a.item === b.item &&
    a.hideIdentity === b.hideIdentity &&
    (a.related ?? []).map((other) => other.id).join() ===
      (b.related ?? []).map((other) => other.id).join() &&
    Boolean(a.onPrev) === Boolean(b.onPrev) &&
    Boolean(a.onNext) === Boolean(b.onNext) &&
    Boolean(a.onSelect) === Boolean(b.onSelect)
  );
}

/** Full-frame inspection dialog with a museum-style wall placard.
 * Pass `hideIdentity` during an active quiz round to zoom without spoilers.
 * Stays mounted after its first open, holding the last work on screen while
 * the closed dialog fades out. */
export function ItemPlacard(props: PlacardProps) {
  const [shown, setShown] = useState<PlacardProps | null>(null);
  if (props.open && props.item && !sameContent(props, shown)) setShown(props);
  const current = props.open && props.item ? props : shown;
  if (!current?.item) return null;
  return <Placard {...current} item={current.item} open={props.open} />;
}

function Placard({
  item,
  open,
  hideIdentity = false,
  related = [],
  onSelect,
  onPrev,
  onNext,
  onClose,
}: PlacardProps & { item: QuizItem }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const wide = isWide(item);

  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" && onPrev) {
        event.preventDefault();
        cue("page");
        onPrev();
      } else if (event.key === "ArrowRight" && onNext) {
        event.preventDefault();
        cue("page");
        onNext();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onPrev, onNext]);

  const details = [item.medium, item.dimensions].filter(Boolean).join(" · ");

  return (
    <Dialog
      open={open}
      size="wide"
      onClose={onClose}
      aria-label={
        hideIdentity ? "Inspect work" : `${item.title}, by ${item.answer}`
      }
      className="max-h-[92svh] overflow-y-auto bg-surface p-5 sm:p-8 backdrop:bg-night/80"
    >
      <div>
        <div className="mb-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {onPrev && (
              <Button
                size="inline"
                onClick={() => {
                  cue("page");
                  onPrev();
                }}
                aria-label="Previous work"
              >
                ← prev
              </Button>
            )}
            {onNext && (
              <Button
                size="inline"
                onClick={() => {
                  cue("page");
                  onNext();
                }}
                aria-label="Next work"
              >
                next →
              </Button>
            )}
          </div>
          <Button ref={closeRef} size="inline" onClick={onClose}>
            close
          </Button>
        </div>

        <div
          className={cx(
            "flex flex-col gap-6",
            !hideIdentity && !wide && "lg:flex-row lg:items-start lg:gap-10"
          )}
        >
          <div className={cx("min-w-0", !hideIdentity && !wide && "lg:flex-1")}>
            {wide ? (
              <PanFrame item={item} />
            ) : (
              <Image
                src={item.image}
                alt={
                  hideIdentity
                    ? "The item to name"
                    : `${item.title}, by ${item.answer}`
                }
                width={Math.round(item.ratio * 1000)}
                height={1000}
                unoptimized
                priority
                referrerPolicy="no-referrer"
                className={cx(
                  "mx-auto size-auto max-w-full",
                  hideIdentity ? "max-h-[80svh]" : "max-h-[68svh]"
                )}
              />
            )}
          </div>

          {!hideIdentity && (
            <div className={cx("w-full", !wide && "lg:w-80 lg:shrink-0")}>
              <p className="text-xs text-muted">{item.group.toLowerCase()}</p>
              <h2 className="mt-1 text-2xl text-primary">{item.answer}</h2>
              <p className="mt-2 text-base text-secondary">{item.title}</p>
              {item.meta && (
                <p className="mt-1 text-sm text-muted">{item.meta}</p>
              )}
              {details && <p className="mt-1 text-xs text-muted">{details}</p>}
              {item.note && (
                <p className="mt-5 text-sm leading-relaxed text-primary">
                  {item.note}
                </p>
              )}
              {item.sourceUrl && (
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="focus-ring mt-5 inline-block text-xs text-link underline decoration-line underline-offset-4 hover:decoration-accent"
                >
                  {item.sourceLabel ? `source: ${item.sourceLabel}` : "source"}
                </a>
              )}
            </div>
          )}
        </div>

        {!hideIdentity && related.length > 0 && onSelect && (
          <div className="mt-8 border-t border-line pt-6">
            <p className="text-xs text-muted">more by {item.answer}</p>
            <ul className="mt-3 flex gap-4 overflow-x-auto pb-1">
              {related.map((other) => (
                <li key={other.id} className="w-28 shrink-0">
                  <Button
                    size="inline"
                    onClick={() => {
                      cue("page");
                      onSelect(other);
                    }}
                    className="group flex w-full flex-col items-stretch justify-start gap-0 border-0 text-left"
                  >
                    <span className="relative block aspect-square w-full overflow-hidden bg-line/30">
                      <Image
                        src={other.tile ?? other.image}
                        alt={other.title}
                        fill
                        unoptimized
                        referrerPolicy="no-referrer"
                        className="object-cover"
                      />
                    </span>
                    <span className="mt-1.5 block truncate text-xs text-secondary group-hover:text-accent">
                      {other.title}
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Dialog>
  );
}
