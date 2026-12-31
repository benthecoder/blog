import { flushSync } from "react-dom";
import { LIFT_CLASS, canLift, markLift } from "@/utils/lift";
import { frameTransitionName } from "./photoTransitionName";

function frameFor(id: string) {
  return document.querySelector<HTMLElement>(
    `[data-photo-frame="${CSS.escape(id)}"]`
  );
}

// Frames carry their name in data-photo-vt, styled in photos.css, so a
// React re-render never puts back a name the lift has parked.
//
// In the viewer the picture is letterboxed inside a stage that spans the
// window, so naming the stage would morph between boxes of different
// shapes. Instead a copy of the picture, sized to exactly the area it is
// drawn in, carries the name for the length of the lift.
function setName(element: Element | null | undefined, value: string) {
  if (!(element instanceof HTMLElement)) return;
  if (element.dataset.photoFrame !== undefined) {
    element.toggleAttribute("data-lift-parked", value === "");
    return;
  }
  markLift(element, value || null);
  element.style.viewTransitionClass = value ? LIFT_CLASS : "";
}

function reveal(viewer: Element | null) {
  const img = pictureIn(viewer);
  if (img) img.style.visibility = "";
  if (viewer instanceof HTMLElement) viewer.classList.remove("ph-lift-blank");
}

function pictureIn(viewer: Element | null) {
  const img =
    viewer instanceof HTMLImageElement ? viewer : viewer?.querySelector("img");
  return img instanceof HTMLImageElement ? img : null;
}

// The viewer's image is often still loading right after it opens, so the
// contact-sheet thumbnail (already decoded, same photo) stands in for it.
function addViewerStandIn(
  viewer: Element | null,
  thumb: HTMLImageElement | null | undefined,
  name: string
) {
  const target = pictureIn(viewer);
  const source =
    target && target.complete && target.naturalWidth ? target : thumb;
  if (!target || !source || !source.naturalWidth) return null;
  const box = target.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  const scale = Math.min(
    box.width / source.naturalWidth,
    box.height / source.naturalHeight
  );
  const width = source.naturalWidth * scale;
  const height = source.naturalHeight * scale;
  const copy = document.createElement("img");
  copy.src = source.currentSrc || source.src;
  copy.alt = "";
  copy.className = "ph-lift-standin";
  copy.style.left = `${box.left + (box.width - width) / 2}px`;
  copy.style.top = `${box.top + (box.height - height) / 2}px`;
  copy.style.width = `${width}px`;
  copy.style.height = `${height}px`;
  copy.style.viewTransitionName = name;
  copy.style.viewTransitionClass = LIFT_CLASS;
  // Inside the open dialog when there is one: Safari does not capture
  // named elements hidden behind a modal dialog's top layer.
  const host = document.querySelector("dialog[open]") ?? document.body;
  host.appendChild(copy);
  // The viewer's own picture would otherwise show in the page snapshot,
  // as a second copy sitting at the destination while the named one travels.
  target.style.visibility = "hidden";
  // The stage paints a blurred placeholder behind the picture; hide it too.
  if (viewer instanceof HTMLElement) viewer.classList.add("ph-lift-blank");
  return copy;
}

/**
 * Runs a lightbox change as a view transition in which the photo travels
 * between its contact-sheet frame and the viewer. `shown` is the photo on
 * screen before the change, `next` the one after (null when closed). Steps
 * between photos, unsupported browsers and reduced motion just update.
 */
// The open viewer's picture stage, found in the DOM so every caller of the
// history hook (the photo stream and the /design specimen) lifts the same way.
function viewerStage() {
  return document.querySelector("dialog.ph-lightbox .ph-lightbox-image");
}

export function liftPhoto(
  shown: string | null,
  next: string | null,
  update: () => void
) {
  const opening = shown === null && next !== null;
  const closing = shown !== null && next === null;
  const id = opening ? next : shown;
  const frame = id ? frameFor(id) : null;
  const picture = frame?.querySelector("img");
  const shownPicture = closing ? pictureIn(viewerStage()) : null;
  // With no pixels there is nothing to lift. Post prints and sketches already
  // close without a transition then; starting one can leave the viewer open
  // in WebKit.
  const noPicture =
    (!picture || picture.naturalWidth === 0) &&
    (opening ||
      (closing && (!shownPicture || shownPicture.naturalWidth === 0)));
  if ((!opening && !closing) || !id || !frame || !canLift() || noPicture) {
    update();
    return;
  }
  const lift = frameTransitionName(id);
  const apply = () => flushSync(update);
  // Marks the lift so the page behind the viewer turns black at once.
  const root = document.documentElement;
  root.classList.add("ph-lifting");
  // Named frames are captured apart from the page, so the others would
  // hang over the viewer. They ride with the page instead during the lift.
  const parked = [
    ...document.querySelectorAll<HTMLElement>("[data-photo-frame]"),
  ].filter(
    (other) => other !== frame && !other.hasAttribute("data-lift-parked")
  );
  for (const other of parked) other.setAttribute("data-lift-parked", "");
  const unpark = () => {
    for (const other of parked) other.removeAttribute("data-lift-parked");
  };
  // The frame already holds `lift`; hand it to the viewer for the
  // transition so the name is never on two elements at once.
  let standIn: HTMLImageElement | null = null;
  if (opening) {
    const transition = document.startViewTransition(() => {
      setName(frame, "");
      apply();
      standIn = addViewerStandIn(viewerStage(), picture, lift);
      if (!standIn) setName(viewerStage(), lift);
    });
    // The frame stays unnamed while the viewer shows its photo; the
    // lightbox hands the name back when it closes (holdFrameName).
    const clear = () => {
      standIn?.remove();
      reveal(viewerStage());
      setName(viewerStage(), "");
      root.classList.remove("ph-lifting");
      unpark();
    };
    transition.finished.then(clear, clear);
  } else {
    standIn = addViewerStandIn(viewerStage(), picture, lift);
    if (!standIn) setName(viewerStage(), lift);
    const transition = document.startViewTransition(() => {
      standIn?.remove();
      reveal(viewerStage());
      setName(viewerStage(), "");
      apply();
      setName(frame, lift);
    });
    transition.finished.then(
      () => {
        standIn?.remove();
        reveal(viewerStage());
        root.classList.remove("ph-lifting");
        unpark();
      },
      () => {
        // Skipped (another transition started): the frame keeps its name.
        setName(frame, lift);
        standIn?.remove();
        reveal(viewerStage());
        root.classList.remove("ph-lifting");
        unpark();
      }
    );
  }
}

/**
 * While the viewer shows a photo, that photo's frame gives up its name, so
 * stepping to another photo never leaves two elements sharing one name.
 */
export function holdFrameName(previous: string | null, shown: string | null) {
  if (previous && previous !== shown) {
    setName(frameFor(previous), frameTransitionName(previous));
  }
  if (shown) setName(frameFor(shown), "");
}
