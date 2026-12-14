"use client";

import { PALETTES, usePalette, type Palette } from "./PaletteProvider";
import { useMounted } from "@/components/hooks/useMounted";
import { SketchIcon } from "@/components/ui/SketchIcon";

const PALETTE_LABELS: Record<Palette, string> = {
  indigo: "indigo",
  olive: "olive",
  gold: "gold",
  steel: "steel",
  vermillion: "vermillion",
  rose: "rose",
};

const PaletteSwitch = () => {
  const mounted = useMounted();
  const { palette, setPalette } = usePalette();

  if (!mounted)
    return <div className="size-11 md:size-12" aria-hidden="true" />;

  const next = PALETTES[(PALETTES.indexOf(palette) + 1) % PALETTES.length];

  return (
    <button
      onClick={() => setPalette(next)}
      data-cuelume-toggle="bloom"
      title={`${PALETTE_LABELS[palette]} → ${PALETTE_LABELS[next]}`}
      aria-label={`Change color palette to ${PALETTE_LABELS[next]}`}
      className="focus-ring flex size-11 touch-manipulation items-center justify-center p-0 m-0 bg-transparent border-none cursor-pointer md:size-12"
    >
      {/* SketchIcon masks the black line art with bg-accent, so the
          drawing tints with the palette it switches to. */}
      <SketchIcon
        src="/icons/palette.svg"
        className="size-6 md:size-12 transition-opacity duration-200 opacity-80 hover:opacity-100"
      />
    </button>
  );
};

export default PaletteSwitch;
