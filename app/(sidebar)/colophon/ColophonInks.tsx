"use client";

import { useEffect, useRef, useState } from "react";
import {
  PALETTES,
  usePalette,
  type Palette,
} from "@/components/layout/PaletteProvider";
import { useMounted } from "@/components/hooks/useMounted";
import { Button } from "@/components/ui/Button";

/** Computed colors come back as #rgb, #rrggbb, or rgb(); show them as #rrggbb. */
function toHex(value: string): string {
  const v = value.trim().toLowerCase();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v);
  if (short)
    return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(v);
  if (!rgb) return "";
  return (
    "#" +
    rgb
      .slice(1, 4)
      .map((n) => Math.round(Number(n)).toString(16).padStart(2, "0"))
      .join("")
  );
}

/**
 * Reads a custom property as the browser resolves it on `el`: a probe inside
 * `el` takes the property as its text color, so var() chains and light/dark
 * roles come back as one computed color.
 */
function readToken(el: Element, property: string): string {
  const probe = document.createElement("span");
  probe.style.color = `var(${property})`;
  el.appendChild(probe);
  const hex = toHex(getComputedStyle(probe).color);
  probe.remove();
  return hex;
}

type Inks = {
  /** Each swatch's own ink, as painted in the current mode. */
  swatches: Partial<Record<Palette, string>>;
  /** The site's active ink and text color, as painted in the current mode. */
  accent: string;
  text: string;
};

const EMPTY: Inks = { swatches: {}, accent: "", text: "" };

export default function ColophonInks() {
  const mounted = useMounted();
  const { palette, setPalette } = usePalette();
  const root = useRef<HTMLSpanElement>(null);
  const [inks, setInks] = useState<Inks>(EMPTY);

  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const read = () => {
      const swatches: Inks["swatches"] = {};
      for (const el of host.querySelectorAll<HTMLElement>("[data-palette]")) {
        const name = el.dataset.palette as Palette;
        swatches[name] = readToken(el, "--role-accent");
      }
      setInks({
        swatches,
        accent: readToken(host, "--role-accent"),
        text: readToken(host, "--role-primary"),
      });
    };
    read();
    // Light/dark and palette both land as attributes on <html>.
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-palette"],
    });
    return () => observer.disconnect();
  }, []);

  return (
    <span ref={root} className="colophon-inks">
      Colors:{" "}
      <span role="group" aria-label="ink" className="inline">
        {PALETTES.map((name) => {
          const active = mounted && palette === name;
          return (
            <Button
              key={name}
              variant="quiet"
              size="inline"
              data-palette={name}
              aria-pressed={active}
              aria-label={`${name} ink`}
              onClick={() => setPalette(name)}
              className="colophon-swatch mr-3 gap-1.5 align-middle"
            >
              <span
                className="inline-block size-3.5 rounded-full bg-accent"
                aria-hidden="true"
              />
              <span className="colophon-ink-hex font-mono text-xs tabular-nums">
                {inks.swatches[name] ?? "\u00a0"}
              </span>
            </Button>
          );
        })}
      </span>
      <span className="colophon-specimen mt-3 block">
        <span className="colophon-specimen-display block text-accent">
          Aa Bb Gg Qq Rr&ensp;0123456789
        </span>
        <span className="colophon-specimen-text block text-primary">
          The quick brown fox jumps over the lazy dog.
        </span>
        <span className="mt-1 block font-mono text-xs text-meta tabular-nums">
          {inks.accent ? `${inks.accent} · ${inks.text}` : "\u00a0"}
        </span>
      </span>
    </span>
  );
}
