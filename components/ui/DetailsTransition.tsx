"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";

// Element-scoped view transitions (element.startViewTransition) are newer
// than the DOM typings, so narrow to the elements that have one.
type ScopedElement = Element & {
  startViewTransition: (update: () => void) => ViewTransition;
};

function canScope(element: Element): element is ScopedElement {
  return (
    "startViewTransition" in element &&
    typeof element.startViewTransition === "function" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

const INTERACTIVE = "a, button, input, select, textarea, label";

// Each <details> in the scope, and the article after a Contents list, is
// named only while the transition runs, so each moves as its own piece.
// Left unnamed, they would ride in the scope's snapshot and crossfade,
// ghosting the old and new positions over each other.
const UNFOLD_CLASS = "unfold";

function namePieces(scope: Element) {
  const named: HTMLElement[] = [];
  scope.querySelectorAll("details").forEach((details, index) => {
    details.dataset.unfold = `unfold-${index}`;
    details.style.viewTransitionClass = UNFOLD_CLASS;
    named.push(details);
  });
  for (const toc of scope.querySelectorAll("details[data-toc]")) {
    const article = toc.nextElementSibling;
    if (article instanceof HTMLElement && article.tagName === "ARTICLE") {
      article.dataset.unfold = "unfold-article";
      article.style.viewTransitionClass = UNFOLD_CLASS;
      named.push(article);
    }
  }
  return () => {
    for (const element of named) {
      delete element.dataset.unfold;
      element.style.viewTransitionClass = "";
    }
  };
}

// Transitions still running per scope. A newer one skips the older, whose
// cleanup must then leave the newer one's names alone.
const running = new WeakMap<Element, number>();

/**
 * Toggles the <details> a summary click (or Enter/Space on it) belongs to
 * inside a view transition scoped to `scope`, so the revealed content and
 * everything below it in the scope move together instead of jumping.
 * Without element-scoped support, or with reduced motion, the click is left
 * alone and the browser toggles <details> as it always has.
 */
function toggleInTransition(scope: Element, event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const target = event.target;
  if (!(target instanceof Element)) return;
  const summary = target.closest("summary");
  if (!summary || !scope.contains(summary)) return;
  // A link or control inside the summary keeps its own click.
  const control = target.closest(INTERACTIVE);
  if (control && control !== summary && summary.contains(control)) return;
  const details = summary.parentElement;
  if (!(details instanceof HTMLDetailsElement)) return;
  if (!canScope(scope)) return;
  event.preventDefault();
  const run = (running.get(scope) ?? 0) + 1;
  running.set(scope, run);
  const unname = namePieces(scope);
  const transition = scope.startViewTransition(() => {
    details.open = !details.open;
  });
  const clear = () => {
    if (running.get(scope) === run) unname();
  };
  transition.finished.then(clear, clear);
}

/**
 * For a <details> that must stay where it is in the DOM: listens on the
 * <details> itself and scopes the transition to its parent.
 */
export function useDetailsTransition<T extends HTMLDetailsElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const details = ref.current;
    const scope = details?.parentElement;
    if (!details || !scope) return;
    const onClick = (event: MouseEvent) => toggleInTransition(scope, event);
    details.addEventListener("click", onClick);
    return () => details.removeEventListener("click", onClick);
  }, []);
  return ref as RefObject<T | null>;
}

/**
 * Wraps a group of <details>, such as a list of flashcards, and scopes
 * their transitions to the wrapper.
 */
export default function DetailsTransition({
  children,
  className,
  openFromHash = false,
}: {
  children: ReactNode;
  className?: string;
  openFromHash?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scope = ref.current;
    if (!scope) return;
    const onClick = (event: MouseEvent) => toggleInTransition(scope, event);
    scope.addEventListener("click", onClick);
    if (!openFromHash) {
      return () => scope.removeEventListener("click", onClick);
    }

    // Browsers open a <details> natively only when the fragment targets its
    // content. Open the linked element itself so the page scrolls to the
    // question, and do it after hydration to avoid a mismatch.
    const openLinked = () => {
      const id = window.location.hash.slice(1);
      if (!id) return;
      for (const details of scope.querySelectorAll("details")) {
        if (details.id === id) details.open = true;
      }
    };
    openLinked();
    window.addEventListener("hashchange", openLinked);
    return () => {
      scope.removeEventListener("click", onClick);
      window.removeEventListener("hashchange", openLinked);
    };
  }, [openFromHash]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
