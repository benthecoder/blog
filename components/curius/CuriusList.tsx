"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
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
  const [saves, setSaves] = useState<Record<string, CuriusSave>>(() =>
    initialSave ? { [initialSave.id]: initialSave } : {}
  );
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
    setOpenId(id);
    syncUrl(id);
    if (saves[id]) return;
    const req = ++openRequest.current;
    void fetch(`/api/curius/save?id=${encodeURIComponent(id)}`)
      .then((response) => response.json())
      .then((body: { save?: CuriusSave }) => {
        if (req !== openRequest.current || !body.save) return;
        setSaves((current) => ({ ...current, [body.save!.id]: body.save! }));
      })
      .catch(() => {});
  }

  function closeSave() {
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
    node?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [openId, saves]);

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasMore || loadingMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        const before = weeks[weeks.length - 1]?.id;
        if (!before) return;
        setLoadingMore(true);
        void fetch(`/api/curius/weeks?before=${encodeURIComponent(before)}`)
          .then((response) => response.json())
          .then((body: { weeks?: ReadingWeek[]; hasMore?: boolean }) => {
            const next = body.weeks ?? [];
            setWeeks((current) => {
              const seen = new Set(current.map((week) => week.id));
              return [...current, ...next.filter((week) => !seen.has(week.id))];
            });
            setHasMore(Boolean(body.hasMore));
          })
          .catch(() => {})
          .finally(() => setLoadingMore(false));
      },
      { rootMargin: "800px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, weeks]);

  return (
    <div className="curius-week">
      {weeks.map((week) => (
        <section key={week.id} className="curius-week-section">
          <h2 className="curius-week-heading">
            <span>{week.label}</span>
            <Link
              href={`/curius/sunday?week=${week.id}`}
              className="curius-week-draft"
            >
              sunday links
            </Link>
          </h2>
          <ol className="curius-week-list">
            {week.links.map((link) => {
              const isOpen = link.id === openId;
              const save = isOpen ? saves[link.id] : null;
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
                  {isOpen ? (
                    <div
                      id={`curius-open-${link.id}`}
                      className="curius-week-open"
                    >
                      {!save ? null : (
                        <>
                          {save.notes.map((note, noteIndex) => (
                            <p
                              key={`note-${noteIndex}`}
                              className="curius-find-note"
                            >
                              {note}
                            </p>
                          ))}
                          {save.passages.map((passage, passageIndex) => (
                            <div
                              key={`passage-${passageIndex}`}
                              className="curius-find-passage"
                            >
                              {passage.text ? (
                                <p className="curius-find-highlight">
                                  {passage.text}
                                </p>
                              ) : null}
                              {passage.comments.map((comment, commentIndex) => (
                                <p
                                  key={`comment-${commentIndex}`}
                                  className="curius-find-comment"
                                >
                                  {comment}
                                </p>
                              ))}
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      {hasMore ? (
        <div
          ref={sentinel}
          className="curius-week-sentinel"
          aria-hidden="true"
        />
      ) : null}
    </div>
  );
}
