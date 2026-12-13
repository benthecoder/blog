"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import Image from "next/image";
import { readsRightToLeft, type QuizItem } from "./quiz";

/** An item much wider than it is tall, shown at a usable height in a frame
 * that pans: drag with a mouse, swipe on touch, or scroll. Opens at the end
 * a reader starts from, and a fade marks each edge with more to see. */
export function PanFrame({ item }: { item: QuizItem }) {
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number } | null>(null);
  const touched = useRef(false);
  const [more, setMore] = useState({ before: false, after: false });
  const rtl = readsRightToLeft(item);
  const start = item.pan?.start;

  const measure = () => {
    const el = frame.current;
    if (!el) return;
    const room = el.scrollWidth - el.clientWidth;
    const before = el.scrollLeft > 2;
    const after = el.scrollLeft < room - 2;
    setMore((prev) =>
      prev.before === before && prev.after === after ? prev : { before, after }
    );
  };

  /** Opens past any frontispiece or inscription: where the main image starts
   * if known, else the middle. A left-to-right item opens at its left edge. */
  const home = () => {
    const el = frame.current;
    if (!el) return;
    const room = el.scrollWidth - el.clientWidth;
    if (!rtl) el.scrollLeft = 0;
    else if (start === undefined) el.scrollLeft = room / 2;
    else
      el.scrollLeft = Math.max(
        0,
        Math.min(room, el.scrollWidth * (1 - start) - el.clientWidth)
      );
    measure();
  };

  useLayoutEffect(home, [item.id, rtl, start]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    touched.current = true;
    if (event.pointerType !== "mouse" || !frame.current) return;
    drag.current = { x: event.clientX, left: frame.current.scrollLeft };
    frame.current.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current || !frame.current) return;
    frame.current.scrollLeft =
      drag.current.left - (event.clientX - drag.current.x);
  };

  return (
    <div
      ref={frame}
      role="region"
      aria-label="Work"
      onScroll={measure}
      onWheel={() => (touched.current = true)}
      onTouchStart={() => (touched.current = true)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      data-quiz-pan
      data-before={more.before || undefined}
      data-after={more.after || undefined}
      className="quiz-pan quiz-wide"
    >
      <Image
        src={item.image}
        alt="The item to name"
        width={Math.round(item.ratio * 1000)}
        height={1000}
        style={{ aspectRatio: item.ratio }}
        unoptimized
        priority
        draggable={false}
        referrerPolicy="no-referrer"
        onLoad={() => (touched.current ? measure() : home())}
        className="h-full w-auto max-w-none select-none"
        data-quiz-image
      />
    </div>
  );
}
