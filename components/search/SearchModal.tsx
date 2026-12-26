"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Dialog } from "@/components/ui/Dialog";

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
  // Bumped on every open so the explorer remounts empty, while the previous
  // contents stay in place through the closing transition.
  const [session, setSession] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openRef = useRef(false);

  // Open on cmd+K / ctrl+K, or custom "openSearch" event (from sidebar button).
  // State resets happen when opening, so a fresh modal is shown each time.
  useEffect(() => {
    const openFresh = () => {
      setSession((count) => count + 1);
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
  }, [open]);

  return (
    <Dialog
      ref={dialogRef}
      open={open}
      onClose={() => setOpen(false)}
      size="full"
      aria-label="Search posts"
    >
      <div
        className="relative mx-auto flex min-h-0 w-full min-w-0 max-w-5xl flex-1 flex-col px-2 text-primary"
        onClick={(event) => event.stopPropagation()}
      >
        {session > 0 && (
          <SearchExplorer key={session} onNavigate={() => setOpen(false)} />
        )}
      </div>
    </Dialog>
  );
}
