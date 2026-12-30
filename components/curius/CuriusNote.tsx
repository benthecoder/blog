"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import type { CuriusSave } from "@/utils/curiusSearch";
import { nextDecayedDuration } from "@/utils/animationDecay";

/** Wide enough for the 240px rail, its 40px gutter and 24px of edge padding
    beside the centered 65ch reading column. */
const RAIL_QUERY = "(min-width: 1112px)";
const RAIL_CLOSE_MS = 200;
const SHEET_CLOSE_MS = 280;

export default function CuriusNote({
  save,
  openId,
  closing = false,
  onClose,
  onExited,
}: {
  save: CuriusSave | null;
  openId: string;
  closing?: boolean;
  onClose: () => void;
  onExited?: () => void;
}) {
  const aside = useRef<HTMLElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  // Share of the usual length this opening runs, after the session's
  // repeat decay (1, 0.5 or 0), with the matching exit time in ms.
  const timing = useRef<{ openId: string; pace: number; ms: number } | null>(
    null
  );
  const [layout, setLayout] = useState<"rail" | "sheet" | null>(null);

  // The rail note is placed beside its open link by CSS
  // (see .curius-note--rail in globals.css), so nothing is measured on
  // scroll. The rail is used only when the window is wide enough for the
  // margin beside the reading column and the browser can place it;
  // otherwise the highlights open as a sheet.
  useLayoutEffect(() => {
    const rail = window.matchMedia(RAIL_QUERY);
    const choose = () =>
      setLayout(
        rail.matches &&
          CSS.supports("anchor-name: --a") &&
          CSS.supports("animation-timeline: view()")
          ? "rail"
          : "sheet"
      );
    choose();
    rail.addEventListener("change", choose);
    return () => rail.removeEventListener("change", choose);
  }, []);

  // Each opening in a tab session plays a little quicker, until repeats
  // snap open. Closing keeps the timing of the opening it ends, so the
  // exit timer below never outlasts the animation.
  useLayoutEffect(() => {
    if (!layout) return;
    if (timing.current?.openId !== openId) {
      if (closing) return;
      const base = layout === "sheet" ? SHEET_CLOSE_MS : RAIL_CLOSE_MS;
      const ms = nextDecayedDuration("curius-note", base);
      timing.current = { openId, pace: ms / base, ms };
    }
    const pace = String(timing.current.pace);
    aside.current?.style.setProperty("--curius-note-pace", pace);
    scrim.current?.style.setProperty("--curius-note-pace", pace);
  }, [closing, layout, openId]);

  useEffect(() => {
    if (!closing) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reduced) {
      onExited?.();
      return;
    }
    const ms =
      timing.current?.ms ??
      (layout === "sheet" ? SHEET_CLOSE_MS : RAIL_CLOSE_MS);
    const timer = window.setTimeout(() => onExited?.(), ms);
    return () => window.clearTimeout(timer);
  }, [closing, layout, onExited]);

  if (typeof document === "undefined" || !layout) return null;

  const body = (
    <aside
      ref={aside}
      id={`curius-open-${openId}`}
      className={
        layout === "rail"
          ? "curius-note curius-note--rail"
          : "curius-note curius-note--sheet"
      }
      data-closing={closing ? "true" : undefined}
      role="dialog"
      aria-label="highlights"
    >
      {layout === "sheet" ? (
        <p className="curius-note-toolbar">
          <Button
            type="button"
            variant="quiet"
            className="curius-note-close"
            onClick={onClose}
          >
            close
          </Button>
        </p>
      ) : null}
      {!save ? null : (
        <>
          {save.notes.map((note, index) => (
            <p key={`note-${index}`} className="curius-find-note">
              {note}
            </p>
          ))}
          {save.passages.map((passage, index) => (
            <div key={`passage-${index}`} className="curius-find-passage">
              {passage.text ? (
                <p className="curius-find-highlight">{passage.text}</p>
              ) : null}
              {passage.comments.map((comment, commentIndex) => (
                <p
                  key={`comment-${commentIndex}`}
                  className="curius-find-comment"
                >
                  {comment}
                </p>
              ))}
            </div>
          ))}
        </>
      )}
    </aside>
  );

  if (layout === "sheet") {
    return createPortal(
      <>
        <div
          ref={scrim}
          className="curius-note-scrim"
          data-closing={closing ? "true" : undefined}
          aria-hidden="true"
          onClick={onClose}
        />
        {body}
      </>,
      document.body
    );
  }

  return createPortal(body, document.body);
}
