"use client";

import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { canPlacePreviewRail } from "@/utils/postPreviewCard";
import type { CuriusSave } from "@/utils/curiusSearch";

export default function CuriusNote({
  save,
  openId,
  anchorId,
  onClose,
}: {
  save: CuriusSave | null;
  openId: string;
  anchorId: string;
  onClose: () => void;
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
      const contentBox = content.getBoundingClientRect();
      if (
        canPlacePreviewRail({
          contentRight: contentBox.right,
          viewportWidth: window.innerWidth,
        })
      ) {
        const itemBox = item.getBoundingClientRect();
        const top = Math.max(8, itemBox.top);
        const maxHeight = Math.max(120, window.innerHeight - top - 8);
        setLayout("rail");
        setPos({
          top,
          left: contentBox.right + 8,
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

  if (typeof document === "undefined" || !layout) return null;

  const body = (
    <aside
      id={`curius-open-${openId}`}
      className={
        layout === "rail"
          ? "curius-note curius-note--rail"
          : "curius-note curius-note--sheet"
      }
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
