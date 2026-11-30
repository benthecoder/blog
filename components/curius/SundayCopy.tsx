"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

export default function SundayCopy({ markdown }: { markdown: string }) {
  const [copied, setCopied] = useState(false);
  if (!markdown) return null;
  return (
    <p className="curius-sunday-copy">
      <Button
        type="button"
        variant="quiet"
        className="curius-sunday-copy-btn"
        onClick={() => {
          void navigator.clipboard.writeText(markdown).then(
            () => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            },
            () => {}
          );
        }}
      >
        {copied ? "copied" : "copy draft"}
      </Button>
    </p>
  );
}
