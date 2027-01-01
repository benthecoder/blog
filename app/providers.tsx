"use client";

import { useEffect, type ReactNode } from "react";
import { ThemeProvider } from "next-themes";
import { bind, setEnabled, setVolume } from "cuelume";
import { readStoredString } from "@/utils/browserStorage";
import { PostPreviewHost } from "@/components/posts/PostLinkPreview";
import { PALETTES, PaletteProvider } from "@/components/layout/PaletteProvider";

export { PALETTES };

const SOUND_VOLUME = 0.6;
const SOUND_STORAGE_KEY = "sound-enabled";
// bind() delegates from `document`, so one call covers every
// data-cuelume-* element, including ones added by later navigations.
function SoundProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    setVolume(SOUND_VOLUME);
    setEnabled(readStoredString(SOUND_STORAGE_KEY) !== "false");
    bind();
  }, []);

  return children;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      enableSystem={false}
      // next-themes would write `color-scheme: light` inline, which drops the
      // `only` that opts the light theme out of Safari's Adaptive Dark Mode.
      // globals.css sets color-scheme for both themes instead.
      enableColorScheme={false}
      disableTransitionOnChange
    >
      <PaletteProvider>
        <SoundProvider>
          {children}
          <PostPreviewHost />
        </SoundProvider>
      </PaletteProvider>
    </ThemeProvider>
  );
}
