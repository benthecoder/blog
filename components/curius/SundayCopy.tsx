"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

export default function SundayCopy({ markdown }: { markdown: string }) {
  const [copied, setCopied] = useState<"idle" | "copied" | "failed">("idle");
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
              setCopied("copied");
              window.setTimeout(() => setCopied("idle"), 1500);
            },
            (error) => {
              console.error("couldn't copy the sunday draft", error);
              setCopied("failed");
              window.setTimeout(() => setCopied("idle"), 1500);
            }
          );
        }}
      >
        {copied === "copied"
          ? "copied"
          : copied === "failed"
            ? "couldn't copy"
            : "copy draft"}
      </Button>
    </p>
  );
}
