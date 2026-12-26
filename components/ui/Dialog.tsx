"use client";

import {
  useEffect,
  useRef,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from "react";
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
  /**
   * `md` and `wide` are centered cards. `full` covers the viewport as a
   * plain surface, for the search palette.
   */
  size?: "md" | "wide" | "full";
  className?: string;
  ref?: Ref<HTMLDialogElement>;
  children: ReactNode;
};

const card =
  "m-auto w-[calc(100vw-2rem)] rounded-xs bg-raised p-8 text-primary shadow-lg outline-none backdrop:bg-night/40";

const sizes = {
  md: cx(card, "max-w-md"),
  wide: cx(card, "max-w-5xl"),
  full: "fixed inset-0 z-100 m-0 hidden size-full max-h-none max-w-none flex-col items-center border-0 bg-surface p-0 pt-[8vh] pb-10 text-inherit backdrop:bg-transparent open:flex",
};

/**
 * Native modal `<dialog>` styled by role tokens so it renders cleanly in
 * notebook, washi, and darkroom themes. Requires an accessible name at the
 * type level, traps focus via `showModal()`, and returns focus on close.
 *
 * The element stays mounted while closed so the CSS enter and exit
 * transitions in globals.css can run. Callers that unmount the dialog on
 * close skip the exit, so keep it mounted and toggle the open prop.
 */
export function Dialog({
  open,
  onClose,
  closeOnBackdrop = true,
  size = "md",
  className,
  ref,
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

  const onClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (closeOnBackdrop && event.target === dialogRef.current) onClose();
  };

  return (
    <dialog
      ref={(node) => {
        dialogRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      }}
      data-ui="dialog"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={onClick}
      className={cx(sizes[size], className)}
      {...aria}
    >
      {children}
    </dialog>
  );
}
