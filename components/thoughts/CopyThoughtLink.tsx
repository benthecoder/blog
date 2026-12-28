"use client";

import { useEffect, useRef, useState } from "react";
import { play } from "cuelume";
import { Button } from "@/components/ui/Button";
import { SITE_URL } from "@/config/site";

const COPIED_MS = 1500;

export default function CopyThoughtLink({ id }: { id: number }) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${SITE_URL}/thoughts/${id}`);
    } catch {
      return;
    }
    setCopied(true);
    play("success");
    window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
  };

  return (
    <Button variant="quiet" size="sm" onClick={() => void copy()}>
      {copied ? "copied" : "copy link"}
      <span role="status" className="sr-only">
        {copied ? "copied" : ""}
      </span>
    </Button>
  );
}
