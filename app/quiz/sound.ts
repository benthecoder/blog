import { play, type SoundName } from "cuelume";

export function cue(name: SoundName): void {
  if (typeof window === "undefined") return;
  try {
    play(name);
  } catch {
    // AudioContext may be unavailable in headless or restricted contexts.
  }
}
