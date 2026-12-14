"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";

export default function ThoughtsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="max-w-3xl mx-auto px-6 py-12 text-center">
      <p className="text-sm text-muted">couldn&apos;t load thoughts</p>
      <Button size="inline" onClick={reset} className="mt-4">
        try again
      </Button>
    </div>
  );
}
