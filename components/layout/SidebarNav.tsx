"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { useState, useEffect, useRef, type CSSProperties } from "react";
import { hoverTick } from "@/utils/hoverTick";
import {
  ANCHOR_TOOLTIP_HIDE_MS,
  navAnchorName,
  supportsCssAnchorPositioning,
} from "@/utils/cssAnchor";
import { cx } from "../ui/cx";
import { Button } from "../ui/Button";
import { SketchIcon } from "../ui/SketchIcon";

const links = [
  { path: "/posts", text: "archive", icon: "archive.svg" },
  { path: "/random", text: "random", icon: "random.svg" },
  { path: "/contact", text: "findme", icon: "contact.svg" },
  { path: "/now", text: "now", icon: "now.svg" },
  { path: "/curius", text: "curius", icon: "bookmark.svg" },
  { path: "/syllabus", text: "syllabus", icon: "code.svg" },
  { path: "/library", text: "library", icon: "library.svg" },
  { path: "/thoughts", text: "thoughts", icon: "thoughts.svg" },
];

type TooltipState = {
  text: string;
  x: number;
  y: number;
  isMobile: boolean;
};

function isActivePath(pathname: string, path: string): boolean {
  return pathname === path || (path !== "/" && pathname.startsWith(`${path}/`));
}

export function SidebarNav() {
  const pathname = usePathname();
  const [spinning, setSpinning] = useState(false);
  const [prefetchPath, setPrefetchPath] = useState<string | null>(null);
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const mobileOpen = openForPath === pathname;
  const toggleRef = useRef<HTMLButtonElement>(null);
  const spinTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const anchorModeRef = useRef<"css" | "js" | null>(null);
  const [anchorMode, setAnchorMode] = useState<"css" | "js" | null>(null);
  const [hoveredLink, setHoveredLink] = useState<TooltipState | null>(null);

  useEffect(() => {
    function onSpin() {
      setSpinning(true);
      if (spinTimer.current) clearTimeout(spinTimer.current);
      spinTimer.current = setTimeout(() => setSpinning(false), 500);
    }
    window.addEventListener("random-spin", onSpin);
    return () => {
      window.removeEventListener("random-spin", onSpin);
      if (spinTimer.current) clearTimeout(spinTimer.current);
    };
  }, []);

  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    },
    []
  );

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenForPath(null);
        toggleRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const resolveMode = (): "css" | "js" => {
    if (anchorModeRef.current) return anchorModeRef.current;
    const mode = supportsCssAnchorPositioning() ? "css" : "js";
    anchorModeRef.current = mode;
    setAnchorMode(mode);
    return mode;
  };

  const cancelHide = () => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  };

  const showTooltip = (
    el: HTMLAnchorElement,
    text: string,
    playSound: boolean
  ) => {
    cancelHide();
    if (playSound) hoverTick();

    if (resolveMode() === "css") {
      setHoveredLink({ text, x: 0, y: 0, isMobile: false });
      return;
    }

    const rect = el.getBoundingClientRect();
    setHoveredLink({
      text,
      x: rect.right,
      y: rect.top,
      isMobile: false,
    });
  };

  const hideTooltip = () => {
    cancelHide();
    hideTimer.current = setTimeout(
      () => setHoveredLink(null),
      ANCHOR_TOOLTIP_HIDE_MS
    );
  };

  const tooltipStyle: CSSProperties | undefined = !hoveredLink
    ? undefined
    : anchorMode === "css"
      ? ({
          "--site-nav-anchor": navAnchorName(hoveredLink.text),
        } as CSSProperties)
      : {
          left: hoveredLink.x + 8,
          top: hoveredLink.y,
        };

  return (
    <>
      <nav
        aria-label="Site navigation"
        data-chrome
        className="lg:fixed lg:top-[max(50%,24.5rem)] lg:left-10 lg:-translate-y-1/2"
      >
        {/* Mobile: quiet serif toggle mirrors FloatingControls on the right,
            and unfurls a 2-column icon + label index so phones don't rely on
            unlabeled icons or hover tooltips. */}
        <Button
          ref={toggleRef}
          size="inline"
          aria-expanded={mobileOpen}
          aria-controls="site-nav-menu"
          onClick={() => setOpenForPath(mobileOpen ? null : pathname)}
          className="absolute top-4 left-4 z-50 min-h-11 px-1 text-sm text-muted hover:text-accent lg:hidden"
        >
          {mobileOpen ? "close" : "menu"}
        </Button>

        <div
          id="site-nav-menu"
          aria-hidden={!mobileOpen}
          className={cx(
            "grid w-full transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none motion-reduce:duration-0 lg:hidden",
            mobileOpen
              ? "mb-8 grid-rows-[1fr] opacity-100"
              : "pointer-events-none mb-4 grid-rows-[0fr] opacity-0"
          )}
        >
          <div className="overflow-hidden">
            <ul className="mx-auto grid max-w-sm grid-cols-2 gap-x-3 gap-y-1 border-y border-line py-3">
              {links.map(({ path, text, icon }) => {
                const active = isActivePath(pathname, path);
                return (
                  <li key={path}>
                    <Link
                      href={path}
                      tabIndex={mobileOpen ? 0 : -1}
                      aria-current={active ? "page" : undefined}
                      prefetch={false}
                      onClick={(e) => {
                        setOpenForPath(null);
                        if (path === "/random") {
                          e.preventDefault();
                          window.dispatchEvent(
                            new CustomEvent("random-dice-click")
                          );
                        }
                      }}
                      className={cx(
                        "focus-ring flex min-h-11 items-center gap-2.5 rounded-sm px-2.5 py-1.5 text-sm transition-colors",
                        active
                          ? "font-bold text-accent"
                          : "text-primary hover:bg-primary/5"
                      )}
                    >
                      <SketchIcon
                        src={`/icons/${icon}`}
                        label=""
                        className={cx(
                          "size-7 shrink-0",
                          path === "/random" && spinning && "dice-spin"
                        )}
                      />
                      <span>{text}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Desktop: fixed vertical hand-drawn mark rail with anchored tooltips. */}
        <div className="hidden lg:flex lg:flex-col lg:flex-nowrap lg:gap-2">
          {links.map(({ path, text, icon }) => {
            const active = isActivePath(pathname, path);
            return (
              <Link
                key={path}
                href={path}
                aria-current={active ? "page" : undefined}
                prefetch={
                  path !== "/random" && prefetchPath === path ? null : false
                }
                className={cx(
                  "site-nav-link focus-ring inline-flex size-9 shrink-0 items-center justify-center transition-opacity",
                  active ? "opacity-50" : "hover:opacity-70"
                )}
                style={
                  {
                    "--site-nav-name": navAnchorName(text),
                  } as CSSProperties
                }
                onMouseEnter={(e) => {
                  setPrefetchPath(path);
                  if (path === "/random") {
                    window.dispatchEvent(new CustomEvent("random-dice-warm"));
                  }
                  showTooltip(e.currentTarget, text, true);
                }}
                onFocus={(e) => {
                  setPrefetchPath(path);
                  if (path === "/random") {
                    window.dispatchEvent(new CustomEvent("random-dice-warm"));
                  }
                  showTooltip(e.currentTarget, text, false);
                }}
                onMouseLeave={hideTooltip}
                onBlur={hideTooltip}
                onClick={
                  path === "/random"
                    ? (e) => {
                        e.preventDefault();
                        window.dispatchEvent(
                          new CustomEvent("random-dice-click")
                        );
                      }
                    : undefined
                }
              >
                <SketchIcon
                  src={`/icons/${icon}`}
                  label={text}
                  className={cx(
                    "size-9",
                    path === "/random" && spinning && "dice-spin"
                  )}
                />
              </Link>
            );
          })}
        </div>
      </nav>

      {hoveredLink && anchorMode && (
        <div
          className="site-nav-tooltip fixed z-50 pointer-events-none px-2 py-1 bg-accent/90 text-surface backdrop-blur-xs rounded-sm text-xs font-medium whitespace-nowrap"
          style={tooltipStyle}
          role="tooltip"
          aria-hidden="true"
        >
          {hoveredLink.text}
        </div>
      )}
    </>
  );
}
