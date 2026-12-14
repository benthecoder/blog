"use client";

import { useSyncExternalStore } from "react";

/** Hydration-safe mounted flag: false during SSR/hydration, true after. */
export function useMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
}
