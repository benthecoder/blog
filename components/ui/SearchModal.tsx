"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

const SearchExplorer = dynamic(
  () => import("@/components/search/SearchExplorer"),
  {
    loading: () => (
      <p role="status" className="py-6 text-sm text-meta">
        loading search…
      </p>
    ),
  }
);

export default function SearchModal() {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openRef = useRef(false);
  const triggerRef = useRef<HTMLElement | null>(null);

  // Open on cmd+K / ctrl+K, or custom "openSearch" event (from sidebar button).
  // State resets happen when opening, so a fresh modal is shown each time.
  useEffect(() => {
    const openFresh = () => {
      setOpen(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        if (openRef.current) {
          setOpen(false);
        } else {
          openFresh();
        }
      }
    };
    const onOpen = () => openFresh();
    const dialog = dialogRef.current;
    document.addEventListener("keydown", onKey);
    document.addEventListener("openSearch", onOpen);
    dialog?.setAttribute("data-search-ready", "");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("openSearch", onOpen);
      dialog?.removeAttribute("data-search-ready");
    };
  }, []);

  useEffect(() => {
    openRef.current = open;
    if (!open) return;

    triggerRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const dialog = dialogRef.current;
    dialog?.showModal();

    const { overflow, paddingRight } = document.body.style;
    const gutter = window.innerWidth - document.documentElement.clientWidth;
    const padding = parseFloat(getComputedStyle(document.body).paddingRight);
    document.body.style.overflow = "hidden";
    if (gutter > 0) document.body.style.paddingRight = `${padding + gutter}px`;
    if (dialog) dialog.style.paddingRight = `${gutter}px`;

    return () => {
      dialog?.close();
      if (dialog) dialog.style.paddingRight = "";
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      if (triggerRef.current?.isConnected) {
        triggerRef.current?.focus({ preventScroll: true });
      }
      triggerRef.current = null;
    };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-label="Search posts"
      className="fixed inset-0 z-100 m-0 hidden size-full max-h-none max-w-none flex-col items-center border-0 bg-surface p-0 pt-[8vh] pb-10 text-inherit backdrop:bg-transparent open:flex"
      onCancel={(event) => {
        event.preventDefault();
        setOpen(false);
      }}
      onClick={() => setOpen(false)}
    >
      <div
        className="relative mx-auto flex min-h-0 w-full min-w-0 max-w-5xl flex-1 flex-col px-2 text-primary"
        onClick={(event) => event.stopPropagation()}
      >
        {open && <SearchExplorer onNavigate={() => setOpen(false)} />}
      </div>
    </dialog>
  );
}
