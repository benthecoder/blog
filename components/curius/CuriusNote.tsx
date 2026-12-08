"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { PREVIEW_RAIL_WIDTH_PX } from "@/utils/postPreviewCard";
import type { CuriusSave } from "@/utils/curiusSearch";

/** Matches the post sidenote: 240px wide, hanging 40px past the reading column. */
const RAIL_GUTTER_PX = 40;
const RAIL_VIEWPORT_PAD_PX = 24;
const RAIL_CLOSE_MS = 200;
const SHEET_CLOSE_MS = 280;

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
  const [layout, setLayout] = useState<"rail" | "sheet" | null>(null);
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  } | null>(null);

  useLayoutEffect(() => {
    function place() {
      const item = document.getElementById(anchorId);
      const content = document.getElementById("content");
      if (!item || !content) {
        setLayout("sheet");
        setPos(null);
        return;
      }
      const itemBox = item.getBoundingClientRect();
      const fits =
        itemBox.right +
          RAIL_GUTTER_PX +
          PREVIEW_RAIL_WIDTH_PX +
          RAIL_VIEWPORT_PAD_PX <=
        window.innerWidth;
      if (fits) {
        const pad = 8;
        const minHeight = 120;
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
        setLayout("rail");
        setPos({
          top,
          left,
          maxHeight,
        });
        return;
      }
      setLayout("sheet");
      setPos(null);
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, { passive: true });
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place);
    };
  }, [anchorId, save]);

  useEffect(() => {
    if (!closing) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reduced) {
      onExited?.();
      return;
    }
    const ms = layout === "sheet" ? SHEET_CLOSE_MS : RAIL_CLOSE_MS;
    const timer = window.setTimeout(() => onExited?.(), ms);
    return () => window.clearTimeout(timer);
  }, [closing, layout, onExited]);

  if (typeof document === "undefined" || !layout) return null;

  const body = (
    <aside
      id={`curius-open-${openId}`}
      className={
        layout === "rail"
          ? "curius-note curius-note--rail"
          : "curius-note curius-note--sheet"
      }
      data-closing={closing ? "true" : undefined}
      style={
        layout === "rail" && pos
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
