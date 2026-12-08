"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

// The admin editor, places map and photo pages provide their own controls.
// Photos and the map are hidden in globals.css rather than here: their
// subdomains rewrite "/" (maps.bneo.xyz → /map), so the server sees /map
// while the browser sees /, and branching on the path breaks hydration.
export function FloatingControls({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) return null;
  return (
    <div
      data-chrome
      className="floating-controls absolute top-4 right-4 z-50 flex items-center gap-0.5 sm:gap-3 lg:fixed"
    >
      {children}
    </div>
  );
}
