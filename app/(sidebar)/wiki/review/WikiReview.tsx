"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { readStoredString, writeStoredString } from "@/utils/browserStorage";
import type { WikiCard } from "@/utils/wiki/cards";
import {
  SRS_STORAGE_KEY,
  dueCards,
  gradeCard,
  nextDueTimestamp,
  nextGoodIntervalDays,
  parseSrsStore,
  type SrsStore,
} from "@/utils/wiki/srs";

function formatNextDue(dueAt: number, now: number): string {
  const days = Math.max(1, Math.ceil((dueAt - now) / (24 * 60 * 60 * 1000)));
  return days === 1 ? "tomorrow" : `in ${days} days`;
}

export function WikiReview({ cards }: { cards: WikiCard[] }) {
  const [sessionNow, setSessionNow] = useState(() => Date.now());
  const [store, setStore] = useState<SrsStore>(() =>
    typeof window === "undefined"
      ? {}
      : parseSrsStore(readStoredString(SRS_STORAGE_KEY))
  );
  const [queue, setQueue] = useState<WikiCard[]>(() =>
    typeof window === "undefined" ? cards : dueCards(cards, store, sessionNow)
  );
  const [revealed, setRevealed] = useState(false);
  const [doneCount, setDoneCount] = useState(0);

  const current = queue[0];

  const persistStore = useCallback((next: SrsStore) => {
    setStore(next);
    writeStoredString(SRS_STORAGE_KEY, JSON.stringify(next));
  }, []);

  const markAgain = useCallback(() => {
    if (!current) return;
    const now = Date.now();
    setSessionNow(now);
    const next = {
      ...store,
      [current.id]: gradeCard(store[current.id], "again", now),
    };
    persistStore(next);
    setRevealed(false);
    setQueue((prev) => (prev.length > 1 ? [...prev.slice(1), prev[0]!] : prev));
  }, [current, store, persistStore]);

  const markGood = useCallback(() => {
    if (!current) return;
    const now = Date.now();
    setSessionNow(now);
    const next = {
      ...store,
      [current.id]: gradeCard(store[current.id], "good", now),
    };
    persistStore(next);
    setRevealed(false);
    setDoneCount((count) => count + 1);
    setQueue((prev) => prev.slice(1));
  }, [current, store, persistStore]);

  const practiceAll = useCallback(() => {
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
    const upcoming = nextDueTimestamp(cards, store, sessionNow);
    return (
      <div className="space-y-4">
        <p className="text-base text-primary">
          {doneCount > 0
            ? `reviewed ${doneCount} ${doneCount === 1 ? "card" : "cards"}. all caught up.`
            : "all caught up for today."}
        </p>
        {upcoming !== null && upcoming > sessionNow && (
          <p className="text-xs text-meta">
            next card due {formatNextDue(upcoming, sessionNow)}.
          </p>
        )}
        <div className="flex items-center gap-4">
          <Button variant="outline" onClick={practiceAll}>
            practice all {cards.length} cards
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

  const nextDays = nextGoodIntervalDays(store[current.id]);

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between text-xs text-meta tabular-nums">
        <Link
          href={`/wiki/${encodeURIComponent(current.slug)}`}
          className="focus-ring hover:text-accent transition-colors"
        >
          {current.pageTitle}
        </Link>
        <span>{queue.length} due</span>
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
            got it · {nextDays}d (2)
          </Button>
        </div>
      )}
    </div>
  );
}
