"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Image from "next/image";
import { SKETCHES } from "@/config/sketches";
import { SKETCH_LIFT, canLift, markLift } from "@/utils/lift";

export default function SketchPage() {
  const [selected, setSelected] = useState<number | null>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const thumbRefs = useRef<(HTMLImageElement | null)[]>([]);
  // Only close with a lift if the viewer opened with one.
  const lifted = useRef(false);
  // A second close (Esc, then a click) while the drawing settles back would
  // start another transition and cut the first one short.
  const settling = useRef(false);

  const viewerImage = () =>
    dialogRef.current?.querySelector<HTMLImageElement>("img[data-sketch-view]");

  const open = (index: number) => {
    const thumb = thumbRefs.current[index];
    // Lift only a drawing that already has pixels, as post prints do.
    if (!thumb || !canLift() || thumb.naturalWidth === 0) {
      lifted.current = false;
      setSelected(index);
      return;
    }
    lifted.current = true;
    markLift(thumb, SKETCH_LIFT);
    const transition = document.startViewTransition(() => {
      markLift(thumb, null);
      flushSync(() => setSelected(index));
      markLift(viewerImage(), SKETCH_LIFT);
    });
    // A skipped transition rejects; leave no name behind either way.
    const clear = () => {
      markLift(thumb, null);
      markLift(viewerImage(), null);
    };
    transition.finished.then(clear, clear);
  };

  const close = () => {
    if (selected === null || settling.current) return;
    const thumb = thumbRefs.current[selected];
    const viewer = viewerImage();
    const shut = () => flushSync(() => setSelected(null));
    if (!thumb || !viewer || !canLift() || !lifted.current) {
      lifted.current = false;
      shut();
      return;
    }
    settling.current = true;
    markLift(viewer, SKETCH_LIFT);
    const transition = document.startViewTransition(() => {
      markLift(viewer, null);
      shut();
      markLift(thumb, SKETCH_LIFT);
    });
    const clear = () => {
      markLift(viewer, null);
      markLift(thumb, null);
      lifted.current = false;
      settling.current = false;
    };
    transition.finished.then(clear, clear);
  };

  // A layout effect, so the dialog is open (or closed) inside the flushSync
  // of a view transition, before the browser snapshots the new state.
  useLayoutEffect(() => {
    if (selected === null) return;
    triggerRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (triggerRef.current?.isConnected) {
        triggerRef.current?.focus({ preventScroll: true });
      }
      triggerRef.current = null;
    };
  }, [selected]);

  const sketch = selected === null ? null : SKETCHES[selected];

  return (
    <div>
      <h1 className="font-bold text-left mb-10 text-2xl">Sketches</h1>
      <p className="mb-5">Drawn with reMarkable 2</p>

      <div className="columns-1 md:columns-2 space-y-1 rounded-md">
        {SKETCHES.map((sketch, index) => (
          <button
            key={sketch.src}
            className="focus-ring break-inside-avoid mb-0 cursor-crosshair w-full text-left"
            onClick={() => open(index)}
          >
            <Image
              ref={(element) => {
                thumbRefs.current[index] = element;
              }}
              src={sketch.src}
              alt={sketch.label}
              width={1000}
              height={200}
            />
          </button>
        ))}
      </div>

      <dialog
        ref={dialogRef}
        aria-label={sketch?.label ?? "Sketch viewer"}
        className="fixed inset-0 m-0 max-h-none size-full max-w-none border-0 p-0 bg-night/75 hidden open:flex justify-center items-center z-50 backdrop:bg-transparent"
        onClick={close}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
      >
        {sketch && (
          <>
            <div className="relative size-full max-w-4xl max-h-[90vh] m-4">
              <Image
                data-sketch-view=""
                src={sketch.src}
                alt={sketch.label}
                fill
                className="object-contain"
              />
            </div>
            <button
              type="button"
              autoFocus
              aria-label="Close sketch"
              onClick={close}
              // Esc or a tap anywhere closes the viewer; this is only for
              // screen readers.
              className="sr-only"
            />
          </>
        )}
      </dialog>
    </div>
  );
}
