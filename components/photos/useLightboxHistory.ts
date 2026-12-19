import { useEffect, useRef, useState } from "react";
import { liftPhoto } from "./photoLift";
import type { StreamPhoto } from "@/types/photostream";

const permalink = (photo: StreamPhoto) =>
  `/photo/${encodeURIComponent(photo.id)}`;

// Gives the lightbox a history entry so back closes it and the address bar
// shows the photo's permalink. Stepping replaces; only opening pushes.
// Opening and closing run as a view transition that carries the photo
// between its frame and the viewer (see photoLift).
export function useLightboxHistory(photos: StreamPhoto[]) {
  const [selected, setSelected] = useState<number | null>(null);
  const pushed = useRef(false);
  // Read inside transitions and popstate, where state may be a render old.
  const current = useRef<number | null>(null);
  const commit = (next: number | null) => {
    current.current = next;
    setSelected(next);
  };
  const idAt = (index: number | null) =>
    index === null ? null : (photos[index]?.id ?? null);
  // Opening and closing lift the photo between its frame and the viewer.
  const show = (next: number | null) =>
    liftPhoto(idAt(current.current), idAt(next), () => commit(next));

  useEffect(() => {
    const onPop = () => {
      const id = window.history.state?.lightbox;
      const index = photos.findIndex((photo) => photo.id === id);
      pushed.current = index !== -1;
      show(index === -1 ? null : index);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos]);

  const onIndex = (next: number | null) => {
    if (next === null) {
      // back() fires popstate, which closes; clearing first guards a double call
      if (pushed.current) {
        pushed.current = false;
        window.history.back();
      } else show(null);
      return;
    }
    const photo = photos[next];
    if (photo) {
      const state = { lightbox: photo.id };
      if (selected === null && !pushed.current) {
        window.history.pushState(state, "", permalink(photo));
        pushed.current = true;
      } else window.history.replaceState(state, "", permalink(photo));
    }
    if (current.current === null) show(next);
    else commit(next);
  };

  return [selected, onIndex] as const;
}
