"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { PanFrame } from "./PanFrame";
import { isWide, type QuizItem } from "./quiz";
import { cue } from "./sound";

/** Full-frame inspection dialog with a museum-style wall placard.
 * Pass `hideIdentity` during an active quiz round to zoom without spoilers. */
export function ItemPlacard({
  item,
  hideIdentity = false,
  related = [],
  onSelect,
  onPrev,
  onNext,
  onClose,
}: {
  item: QuizItem;
  hideIdentity?: boolean;
  related?: QuizItem[];
  onSelect?: ((item: QuizItem) => void) | undefined;
  onPrev?: (() => void) | undefined;
  onNext?: (() => void) | undefined;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const wide = isWide(item);

  useEffect(() => {
    previousFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
      previousFocus.current?.focus();
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "ArrowLeft" && onPrev) {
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
  }, [onClose, onPrev, onNext]);

  const details = [item.medium, item.dimensions].filter(Boolean).join(" · ");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        hideIdentity ? "Inspect work" : `${item.title}, by ${item.answer}`
      }
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-night/80 p-4 sm:p-8"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={cx(
          "max-h-[92svh] w-full overflow-y-auto rounded-xs bg-surface p-5 sm:p-8",
          hideIdentity ? "max-w-5xl" : "max-w-5xl"
        )}
      >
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
    </div>
  );
}
