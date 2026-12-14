"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ZEN_EVENT,
  ZEN_INIT_SCRIPT,
  isZen,
  syncZen,
  toggleZen,
  zenAvailable,
  zenKeyAction,
} from "@/utils/zen";

const FIELD = "input, textarea, select, [contenteditable]";
const OVERLAY = "dialog[open], [aria-modal='true']";

// Mounts the "z" shortcut and keeps <html data-zen> in step with the page.
// The look is all CSS (see ZEN MODE in globals.css); nothing visible renders
// here, only a live region so a screen reader hears the change.
export function ZenMode() {
  const pathname = usePathname();
  const [announcement, setAnnouncement] = useState("");

  // Before paint, so soft navigation between a post and another page never
  // flashes the wrong state.
  useLayoutEffect(() => syncZen(pathname), [pathname]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target instanceof Element ? e.target : null;
      const action = zenKeyAction({
        key: e.key,
        defaultPrevented: e.defaultPrevented,
        repeat: e.repeat,
        composing: e.isComposing,
        modified: e.metaKey || e.ctrlKey || e.altKey || e.shiftKey,
        blocked: !!target?.closest(FIELD) || !!document.querySelector(OVERLAY),
        available: zenAvailable(window.location.pathname),
        zen: isZen(),
      });
      if (action) toggleZen();
    }
    function onChange(e: Event) {
      const on = e instanceof CustomEvent && e.detail?.on === true;
      setAnnouncement(on ? "Zen mode on" : "Zen mode off");
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(ZEN_EVENT, onChange);
    document.documentElement.setAttribute("data-zen-ready", "");
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(ZEN_EVENT, onChange);
      document.documentElement.removeAttribute("data-zen-ready");
    };
  }, []);

  return (
    <>
      <script
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: ZEN_INIT_SCRIPT }}
      />
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </>
  );
}
