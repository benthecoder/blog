"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cx } from "./cx";

type AccessibleName =
  | { "aria-label": string; "aria-labelledby"?: never }
  | { "aria-labelledby": string; "aria-label"?: never };

export type DialogProps = AccessibleName & {
  open: boolean;
  onClose: () => void;
  "aria-describedby"?: string;
  /** Clicking the backdrop closes the dialog. Defaults to true. */
  closeOnBackdrop?: boolean;
  size?: "md" | "wide";
  className?: string;
  children: ReactNode;
};

/**
 * Native modal `<dialog>` styled by role tokens so it renders cleanly in
 * notebook, washi, and darkroom themes. Requires an accessible name at the
 * type level, traps focus via `showModal()`, and returns focus on close.
 */
export function Dialog({
  open,
  onClose,
  closeOnBackdrop = true,
  size = "md",
  className,
  children,
  ...aria
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;

    triggerRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    if (!dialog.open) dialog.showModal();

    return () => {
      if (dialog.open) dialog.close();
      if (triggerRef.current?.isConnected) {
        triggerRef.current.focus({ preventScroll: true });
      }
      triggerRef.current = null;
    };
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      data-ui="dialog"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (closeOnBackdrop && event.target === dialogRef.current) onClose();
      }}
      className={cx(
        "m-auto w-[calc(100vw-2rem)] rounded-xs bg-raised p-8 text-primary shadow-lg outline-none backdrop:bg-night/40",
        size === "wide" ? "max-w-5xl" : "max-w-md",
        className
      )}
      {...aria}
    >
      {children}
    </dialog>
  );
}
