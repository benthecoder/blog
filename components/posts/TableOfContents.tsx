"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { cx } from "@/components/ui/cx";
import { useDetailsTransition } from "@/components/ui/DetailsTransition";
import { tocAnchorName } from "@/utils/cssAnchor";
import type { TocEntry } from "@/utils/content/toc";

// Desktop-only rail rendered to the right of the post column. Scrollspy is
// scroll-position based (topmost heading above the reading line) rather than
// IntersectionObserver, so exactly one entry is active at all times.
const TableOfContents = ({ items }: { items: TocEntry[] }) => {
  const [activeId, setActiveId] = useState<string | null>(null);
  // The tick stays where it last was above the first heading (it fades out
  // instead of gliding back), and `glide` switches the transition on only
  // after the first placement so a deep link doesn't slide in from the top.
  const [tickId, setTickId] = useState(items[0]?.id ?? null);
  const [glide, setGlide] = useState(false);
  // The post column scopes the transition, so opening Contents moves the
  // article below it along instead of jumping. The <details> stays a direct
  // child of the column: the sidenote rules in globals.css select it there.
  const contentsRef = useDetailsTransition<HTMLDetailsElement>();

  useEffect(() => {
    if (items.length === 0) return;

    const headings = items.map((item) => ({
      id: item.id,
      element: document.getElementById(item.id),
    }));
    let frame: number | null = null;
    const update = () => {
      frame = null;
      let current: string | null = null;
      for (const { id, element: el } of headings) {
        if (el && el.getBoundingClientRect().top <= 120) {
          current = id;
        }
      }
      // At the end of the page the last headings may sit below the reading
      // line with nowhere left to scroll, so the bottom belongs to the last.
      const root = document.documentElement;
      const scrollable = root.scrollHeight > window.innerHeight + 2;
      if (
        scrollable &&
        window.innerHeight + window.scrollY >= root.scrollHeight - 2
      ) {
        current = items[items.length - 1]?.id ?? current;
      }
      setActiveId(current);
      if (current) setTickId(current);
    };
    const onScroll = () => {
      if (frame === null) frame = requestAnimationFrame(update);
    };

    update();
    const settle = requestAnimationFrame(() => setGlide(true));
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(settle);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [items]);

  if (items.length === 0) return null;

  // Indent only real sub-sections: a post whose headings are all h3 would
  // otherwise carry a dead indent on every entry and push the text off the rule.
  const topDepth = Math.min(...items.map((item) => item.depth));

  return (
    <>
      {/* Desktop: rail in the whitespace right of the post column. */}
      <nav
        aria-label="Table of contents"
        data-chrome
        className="hidden xl:block absolute left-full top-0 bottom-0 ml-12 w-52"
      >
        {/* The wrapper, not the scrolling list, holds the tick: the list clips
            at its padding edge, which would cut the tick off the rule. */}
        <div
          data-toc-rail
          data-glide={glide || undefined}
          data-idle={activeId === null || undefined}
          className="sticky top-24"
          style={
            tickId
              ? ({
                  "--toc-anchor": tocAnchorName(
                    items.findIndex((item) => item.id === tickId)
                  ),
                } as CSSProperties)
              : undefined
          }
        >
          <ul className="max-h-[75vh] overflow-y-auto flex flex-col gap-2 text-xs leading-snug text-pretty border-l border-line pl-3">
            {items.map((item, index) => (
              <li
                key={item.id}
                className={cx("toc-item", item.depth > topDepth && "pl-3")}
                style={{ "--toc-name": tocAnchorName(index) } as CSSProperties}
              >
                <a
                  href={`#${item.id}`}
                  aria-current={activeId === item.id ? "location" : undefined}
                  // Without anchor positioning the active line carries the
                  // whole signal: weight plus a muted→strong jump (`ink` and
                  // `ink-soft` are the same value in some palettes). With it,
                  // the tick is the weight and globals.css drops the bold.
                  className={cx(
                    "toc-link block transition-colors duration-150",
                    activeId === item.id
                      ? "font-medium text-primary"
                      : "text-muted hover:text-primary"
                  )}
                >
                  {item.text}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </nav>

      {/* Mobile/tablet: collapsed block between title and body. */}
      <details
        ref={contentsRef}
        data-toc
        data-chrome
        className="xl:hidden mb-8 text-sm text-meta"
      >
        <summary className="cursor-pointer select-none w-fit hover:text-accent transition-colors duration-150">
          Contents
        </summary>
        <ul className="mt-2 space-y-1.5 border-l border-line pl-4">
          {items.map((item) => (
            <li key={item.id} className={item.depth === 3 ? "pl-3" : ""}>
              <a
                href={`#${item.id}`}
                className="block hover:text-accent transition-colors duration-150"
              >
                {item.text}
              </a>
            </li>
          ))}
        </ul>
      </details>
    </>
  );
};

export default TableOfContents;
