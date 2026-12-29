// One lift for the whole site: a picture travels from its place on the page
// into its viewer and back (post prints, the photo contact sheet, sketches).
// Lifted elements carry the `lift` view-transition-class, styled once in
// globals.css.
export const LIFT_CLASS = "lift";

/** The name a post print and its viewer share while the photo travels. */
export const POST_LIFT = "photo-lift";

/** The name a sketch and its viewer share while the drawing travels. */
export const SKETCH_LIFT = "sketch-lift";

export function canLift() {
  return (
    "startViewTransition" in document &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Names an element for the lift, or clears the name with null. The name goes
 * in data-lift, which globals.css turns into the view-transition-name, so a
 * React re-render that rewrites style never drops it mid-lift.
 */
export function markLift(
  element: Element | null | undefined,
  name: string | null
) {
  if (!(element instanceof HTMLElement || element instanceof SVGElement))
    return;
  if (name) element.setAttribute("data-lift", name);
  else element.removeAttribute("data-lift");
}
