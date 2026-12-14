"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import type { WikiCard } from "@/utils/wiki/cards";

export function WikiReview({ cards }: { cards: WikiCard[] }) {
  const [queue, setQueue] = useState<WikiCard[]>(cards);
  const [revealed, setRevealed] = useState(false);
  const [doneCount, setDoneCount] = useState(0);

  const current = queue[0];

  const markAgain = useCallback(() => {
    setRevealed(false);
    setQueue((prev) => (prev.length > 1 ? [...prev.slice(1), prev[0]!] : prev));
  }, []);

  const markGood = useCallback(() => {
    setRevealed(false);
    setDoneCount((count) => count + 1);
    setQueue((prev) => prev.slice(1));
  }, []);

  const restart = useCallback(() => {
    setQueue(cards);
    setRevealed(false);
    setDoneCount(0);
  }, [cards]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (!current) return;
      if (event.code === "Space" && !revealed) {
        event.preventDefault();
        setRevealed(true);
      } else if (revealed && event.key === "1") {
        event.preventDefault();
        markAgain();
      } else if (revealed && (event.key === "2" || event.key === "Enter")) {
        event.preventDefault();
        markGood();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [current, revealed, markAgain, markGood]);

  if (cards.length === 0) {
    return (
      <p className="text-sm text-muted">
        no flashcards yet. add a <code>## cards</code> section with{" "}
        <code>Q:</code> and <code>A:</code> lines to any wiki page.
      </p>
    );
  }

  if (!current) {
    return (
      <div className="space-y-4">
        <p className="text-base text-primary">
          reviewed all {doneCount} cards.
        </p>
        <div className="flex items-center gap-4">
          <Button variant="outline" onClick={restart}>
            review again
          </Button>
          <Link
            href="/wiki"
            className="focus-ring text-sm text-meta hover:text-accent"
          >
            back to wiki
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between text-xs text-meta tabular-nums">
        <Link
          href={`/wiki/${encodeURIComponent(current.slug)}`}
          className="focus-ring hover:text-accent transition-colors"
        >
          {current.pageTitle}
        </Link>
        <span>{queue.length} left</span>
      </div>

      <div className="border-t border-b border-line py-8 space-y-6">
        <p className="text-lg leading-relaxed text-primary">
          {current.question}
        </p>

        {revealed ? (
          <p className="text-base leading-relaxed text-secondary whitespace-pre-line">
            {current.answer}
          </p>
        ) : (
          <Button variant="outline" onClick={() => setRevealed(true)}>
            show answer
          </Button>
        )}
      </div>

      {revealed && (
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={markAgain}>
            again (1)
          </Button>
          <Button variant="solid" onClick={markGood}>
            got it (2)
          </Button>
        </div>
      )}
    </div>
  );
}
