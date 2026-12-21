import { nextDecayedDuration } from "@/utils/animationDecay";

/**
 * Plays a short enter on a freshly mounted element: it scales up from
 * `origin` (a point in the element's own box) while fading in. Under
 * prefers-reduced-motion only the opacity changes. Repeat opens in one tab
 * session run quicker, until they snap open. Returns the share of the usual
 * length that played (1, 0.5 or 0), so a companion animation can keep step.
 */
export function animateIn(
  element: HTMLElement,
  {
    from,
    duration,
    origin,
    easing = "ease-out",
  }: { from: number; duration: number; origin: string; easing?: string }
): number {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  element.style.transformOrigin = origin;
  const ms = nextDecayedDuration("admin-enter", duration);
  element.animate(
    [
      { opacity: 0, transform: reduced ? "none" : `scale(${from})` },
      { opacity: 1, transform: "none" },
    ],
    { duration: ms, easing }
  );
  return duration > 0 ? ms / duration : 1;
}
