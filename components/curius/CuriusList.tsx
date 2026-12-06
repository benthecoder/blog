"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import CuriusNote from "@/components/curius/CuriusNote";
import { quietThoughtNote } from "@/utils/curiusNote";
import type { CuriusSave } from "@/utils/curiusSearch";
import { type ReadingWeek } from "@/utils/curiusWeeks";

function highlightLabel(count: number): string {
  return count === 1 ? "1 highlight" : `${count} highlights`;
}

export default function CuriusList({
  initialWeeks,
  hasMore: initialHasMore = false,
  initialOpenId = "",
  initialSave = null,
}: {
  initialWeeks: ReadingWeek[];
  hasMore?: boolean;
  initialOpenId?: string;
  initialSave?: CuriusSave | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [, startTransition] = useTransition();
  const [openId, setOpenId] = useState(initialOpenId);
  const [weeks, setWeeks] = useState(initialWeeks);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [saves, setSaves] = useState<Record<string, CuriusSave>>(() =>
    initialSave ? { [initialSave.id]: initialSave } : {}
  );
  const [exitId, setExitId] = useState("");
  const openRequest = useRef(0);
  const sentinel = useRef<HTMLDivElement>(null);

  function syncUrl(nextOpen: string) {
    const search = nextOpen
      ? `?open=${encodeURIComponent(nextOpen)}`
      : pathname;
    startTransition(() => {
      router.replace(search.startsWith("?") ? `${pathname}${search}` : search, {
        scroll: false,
      });
    });
  }

  function openSave(id: string) {
    setExitId("");
    setOpenId(id);
    syncUrl(id);
    if (saves[id]) return;
    const req = ++openRequest.current;
    void fetch(`/api/curius/save?id=${encodeURIComponent(id)}`)
      .then((response) => {
        if (!response.ok) throw new Error(`save ${response.status}`);
        return response.json() as Promise<{ save?: CuriusSave }>;
      })
      .then((body) => {
        if (req !== openRequest.current) return;
        if (!body.save) throw new Error("save missing");
        setSaves((current) => ({ ...current, [body.save!.id]: body.save! }));
      })
      .catch((error) => {
        if (req !== openRequest.current) return;
        console.error("couldn't load the curius save", error);
      });
  }

  function closeSave() {
    if (!openId) return;
    setExitId(openId);
    setOpenId("");
    syncUrl("");
  }

  function toggleSave(id: string) {
    if (openId === id) closeSave();
    else openSave(id);
  }

  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !openId || event.metaKey || event.ctrlKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      event.preventDefault();
      setExitId(openId);
      setOpenId("");
      startTransition(() => {
        router.replace(pathname, { scroll: false });
      });
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [openId, pathname, router]);

  useEffect(() => {
    if (!openId) return;
    const node = document.getElementById(`curius-hit-${openId}`);
    node?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [openId]);

  const loadMore = useCallback(() => {
    const before = weeks[weeks.length - 1]?.id;
    if (!before || loadingMore) return;
    setLoadingMore(true);
    setLoadError(false);
    void fetch(`/api/curius/weeks?before=${encodeURIComponent(before)}`)
      .then((response) => {
        if (!response.ok) throw new Error(`weeks ${response.status}`);
        return response.json() as Promise<{
          weeks?: ReadingWeek[];
          hasMore?: boolean;
        }>;
      })
      .then((body) => {
        const next = body.weeks ?? [];
        setWeeks((current) => {
          const seen = new Set(current.map((week) => week.id));
          return [...current, ...next.filter((week) => !seen.has(week.id))];
        });
        setHasMore(Boolean(body.hasMore));
      })
      .catch((error) => {
        console.error("couldn't load more curius weeks", error);
        setLoadError(true);
      })
      .finally(() => setLoadingMore(false));
  }, [loadingMore, weeks]);

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasMore || loadingMore || loadError) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: "800px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, loadError, loadMore, weeks]);

  const noteId = openId || exitId;
  const openSaveData = noteId ? (saves[noteId] ?? null) : null;

  return (
    <div className="curius-week">
      {weeks.map((week) => (
        <section key={week.id} className="curius-week-section">
          <h2 className="curius-week-heading">
            <span>{week.label}</span>
          </h2>
          <ol className="curius-week-list">
            {week.links.map((link) => {
              const isOpen = link.id === openId || link.id === exitId;
              return (
                <li
                  key={link.id}
                  id={`curius-hit-${link.id}`}
                  className="curius-week-item"
                  data-open={isOpen ? "true" : "false"}
                >
                  <p className="curius-week-line">
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="curius-find-title"
                    >
                      {link.title}
                    </a>
                  </p>
                  <p className="curius-find-meta">
                    <span className="curius-find-host">{link.host}</span>
                    {link.highlightCount > 0 ? (
                      <Button
                        type="button"
                        variant="quiet"
                        className="curius-week-mark"
                        aria-expanded={isOpen}
                        aria-controls={`curius-open-${link.id}`}
                        onClick={() => toggleSave(link.id)}
                      >
                        {highlightLabel(link.highlightCount)}
                      </Button>
                    ) : null}
                  </p>
                  {link.thought ? (
                    <p className="curius-week-thought">
                      {quietThoughtNote(link.thought.content)}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      {hasMore && loadError ? (
        <p className="mt-8">
          <Button
            type="button"
            variant="quiet"
            className="text-meta underline underline-offset-2"
            onClick={loadMore}
          >
            try again
          </Button>
        </p>
      ) : hasMore ? (
        <div
          ref={sentinel}
          className="curius-week-sentinel"
          aria-hidden="true"
        />
      ) : null}
      {noteId ? (
        <CuriusNote
          save={openSaveData}
          openId={noteId}
          anchorId={`curius-hit-${noteId}`}
          closing={Boolean(exitId) && !openId}
          onClose={closeSave}
          onExited={() => setExitId("")}
        />
      ) : null}
    </div>
  );
}
