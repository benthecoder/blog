"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { PREVIEW_RAIL_WIDTH_PX } from "@/utils/postPreviewCard";
import type { CuriusSave } from "@/utils/curiusSearch";
import { nextDecayedDuration } from "@/utils/animationDecay";

/** Matches the post sidenote: 240px wide, hanging 40px past the reading column. */
const RAIL_GUTTER_PX = 40;
const RAIL_VIEWPORT_PAD_PX = 24;
const RAIL_CLOSE_MS = 200;
const SHEET_CLOSE_MS = 280;
const RAIL_PAD_PX = 8;
const RAIL_MIN_HEIGHT_PX = 120;
const CURIUS_NOTE_ANCHOR = "--curius-note";

export default function CuriusNote({
  save,
  openId,
  anchorId,
  closing = false,
  onClose,
  onExited,
}: {
  save: CuriusSave | null;
  openId: string;
  anchorId: string;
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
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  } | null>(null);
  // With CSS anchor positioning the rail note is placed by CSS alone, so
  // scrolling never measures or re-renders. Browsers without it keep the
  // measured placement below.
  const [anchored, setAnchored] = useState(false);

  useLayoutEffect(() => {
    const css = CSS.supports("anchor-name: --a");
    setAnchored(css);

    function chooseLayout() {
      const item = document.getElementById(anchorId);
      if (!item) {
        setLayout("sheet");
        return false;
      }
      const fits =
        item.getBoundingClientRect().right +
          RAIL_GUTTER_PX +
          PREVIEW_RAIL_WIDTH_PX +
          RAIL_VIEWPORT_PAD_PX <=
        window.innerWidth;
      setLayout(fits ? "rail" : "sheet");
      if (!fits) setPos(null);
      return fits;
    }

    if (css) {
      // Only the rail-or-sheet choice needs measuring, and only when the
      // window or the list changes size.
      const item = document.getElementById(anchorId);
      const measureControls = () => {
        // Resting position, not the painted one: the controls slide away
        // while you scroll, and the note should not follow them up.
        const controls =
          document.querySelector<HTMLElement>(".floating-controls");
        const controlsBottom = controls
          ? controls.offsetTop + controls.offsetHeight
          : 0;
        document.documentElement.style.setProperty(
          "--curius-note-min-top",
          `${Math.max(RAIL_PAD_PX, controlsBottom + RAIL_PAD_PX)}px`
        );
      };
      const onResize = () => {
        chooseLayout();
        measureControls();
      };
      onResize();
      window.addEventListener("resize", onResize);
      const observer = new ResizeObserver(onResize);
      if (item) observer.observe(item);
      return () => {
        window.removeEventListener("resize", onResize);
        observer.disconnect();
      };
    }

    function place() {
      if (!chooseLayout()) return;
      const item = document.getElementById(anchorId);
      if (!item) return;
      const itemBox = item.getBoundingClientRect();
      const pad = RAIL_PAD_PX;
      const minHeight = RAIL_MIN_HEIGHT_PX;
      // Resting position, not the painted one: the controls slide away
      // while you scroll, and the note should not follow them up.
      const controls =
        document.querySelector<HTMLElement>(".floating-controls");
      const controlsBottom = controls
        ? controls.offsetTop + controls.offsetHeight
        : 0;
      const minTop = Math.max(pad, controlsBottom + pad);
      const top = Math.min(
        Math.max(minTop, itemBox.top),
        window.innerHeight - pad - minHeight
      );
      const maxHeight = window.innerHeight - top - pad;
      const left = Math.min(
        itemBox.right + RAIL_GUTTER_PX,
        window.innerWidth - PREVIEW_RAIL_WIDTH_PX - RAIL_VIEWPORT_PAD_PX
      );
      setPos({ top, left, maxHeight });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, { passive: true });
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place);
    };
  }, [anchorId, save]);

  // The open item is the rail note's anchor while the note is shown.
  useLayoutEffect(() => {
    if (!anchored || layout !== "rail") return;
    const item = document.getElementById(anchorId);
    if (!item) return;
    item.style.setProperty("anchor-name", CURIUS_NOTE_ANCHOR);
    return () => {
      item.style.removeProperty("anchor-name");
    };
  }, [anchored, layout, anchorId]);

  // Chromium can leave an anchored note's stretched height at the value it
  // had when the note opened, so after scrolling the note may run past the
  // bottom edge or stop short of it. Re-resolving the anchor on scroll lays
  // it out again. This touches style only; React does not re-render.
  useEffect(() => {
    if (!anchored || layout !== "rail") return;
    let frame = 0;
    const refresh = () => {
      // After the scroll has moved the anchor, not during it.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const note = aside.current;
        if (!note) return;
        note.style.positionAnchor = "none";
        note.getBoundingClientRect();
        note.style.positionAnchor = "";
      });
    };
    window.addEventListener("scroll", refresh, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", refresh);
    };
  }, [anchored, layout]);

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
      data-anchored={layout === "rail" && anchored && !pos ? "true" : undefined}
      data-closing={closing ? "true" : undefined}
      style={
        layout === "rail" && pos && !anchored
          ? { top: pos.top, left: pos.left, maxHeight: pos.maxHeight }
          : undefined
      }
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
