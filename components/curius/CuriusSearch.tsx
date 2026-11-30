"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import MarkedText from "@/components/curius/MarkedText";
import { markSpans } from "@/utils/curiusMark";
import {
  shortAge,
  type CuriusHit,
  type CuriusPassage,
  type CuriusSave,
} from "@/utils/curiusSearch";

type Tag = { name: string; slug: string };

function passageMatches(passage: CuriusPassage, query: string): boolean {
  if (!query.trim()) return false;
  const fields = [passage.text, ...passage.comments];
  for (const field of fields) {
    const spans = markSpans(field, query);
    for (const span of spans) {
      if (span.match) return true;
    }
  }
  return false;
}

function savedOn(createdAt: string): string {
  const date = new Date(createdAt);
  if (!Number.isFinite(date.getTime())) return "";
  return date
    .toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "America/Chicago",
    })
    .toLowerCase()
    .replace(/,/g, "");
}

export default function CuriusSearch({
  initialQuery,
  initialTag,
  initialHits,
  initialOpenId = "",
  initialSave = null,
  tags,
}: {
  initialQuery: string;
  initialTag: string;
  initialHits: CuriusHit[];
  initialOpenId?: string;
  initialSave?: CuriusSave | null;
  tags: Tag[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [, startTransition] = useTransition();
  const [query, setQuery] = useState(initialQuery);
  const [tag, setTag] = useState(initialTag);
  const [hits, setHits] = useState(initialHits);
  const [active, setActive] = useState(() => {
    const index = initialHits.findIndex((hit) => hit.id === initialOpenId);
    return index >= 0 ? index : 0;
  });
  const [openId, setOpenId] = useState(initialOpenId);
  const [saves, setSaves] = useState<Record<string, CuriusSave>>(() =>
    initialSave ? { [initialSave.id]: initialSave } : {}
  );
  const request = useRef(0);
  const openRequest = useRef(0);

  function syncUrl(nextQuery: string, nextTag: string, nextOpen: string) {
    const params = new URLSearchParams();
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    if (nextTag) params.set("tag", nextTag);
    if (nextOpen) params.set("open", nextOpen);
    const search = params.toString();
    startTransition(() => {
      router.replace(search ? `${pathname}?${search}` : pathname, {
        scroll: false,
      });
    });
  }

  function openSave(id: string) {
    setOpenId(id);
    syncUrl(query, tag, id);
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
    syncUrl(query, tag, "");
  }

  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        openId &&
        !event.metaKey &&
        !event.ctrlKey
      ) {
        const target = event.target as HTMLElement | null;
        if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
        event.preventDefault();
        closeSave();
        return;
      }
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey)
        return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (target?.isContentEditable) return;
      event.preventDefault();
      input.current?.focus();
      input.current?.select();
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [openId, query, tag]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === initialQuery.trim() && tag === initialTag) {
      setHits(initialHits);
      return;
    }
    const id = ++request.current;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (trimmed) params.set("q", trimmed);
      if (tag) params.set("tag", tag);
      void (async () => {
        try {
          const response = await fetch(`/api/curius/search?${params}`);
          const body = (await response.json()) as { hits?: CuriusHit[] };
          if (id !== request.current) return;
          const next = body.hits ?? [];
          let index = 0;
          if (openId) {
            for (let i = 0; i < next.length; i += 1) {
              if (next[i]?.id === openId) {
                index = i;
                break;
              }
            }
          }
          setHits(next);
          setActive(index);
        } catch {
          if (id !== request.current) return;
          setHits([]);
        }
      })();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [query, tag, initialQuery, initialTag, initialHits, openId]);

  function onQuery(value: string) {
    setQuery(value);
    syncUrl(value, tag, openId);
  }

  function onTag(next: string) {
    const value = next === tag ? "" : next;
    setTag(value);
    syncUrl(query, value, openId);
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      if (openId) {
        event.preventDefault();
        closeSave();
        return;
      }
      if (query) {
        event.preventDefault();
        onQuery("");
      } else {
        input.current?.blur();
      }
      return;
    }
    if (!hits.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((value) => (value + 1) % hits.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((value) => (value - 1 + hits.length) % hits.length);
    } else if (event.key === "Enter") {
      const hit = hits[active];
      if (hit) {
        event.preventDefault();
        openSave(hit.id);
      }
    }
  }

  const searching = Boolean(query.trim() || tag);
  const openSaveData = openId ? (saves[openId] ?? null) : null;
  const openPassages = openSaveData
    ? [...openSaveData.passages].sort(
        (a, b) =>
          Number(passageMatches(b, query)) - Number(passageMatches(a, query))
      )
    : [];

  return (
    <div className="curius-find">
      <div className="curius-find-bar">
        <label htmlFor={inputId} className="curius-find-label">
          search
        </label>
        <input
          id={inputId}
          ref={input}
          type="search"
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          onKeyDown={onKeyDown}
          aria-controls="curius-results"
          aria-activedescendant={
            hits[active] ? `curius-hit-${hits[active].id}` : undefined
          }
        />
      </div>
      {tags.length > 0 ? (
        <p className="curius-find-tags">
          {tags.map((item) => (
            <Button
              key={item.slug}
              type="button"
              variant="quiet"
              size="sm"
              className="curius-find-tag"
              data-active={item.slug === tag ? "true" : "false"}
              aria-pressed={item.slug === tag}
              onClick={() => onTag(item.slug)}
            >
              {item.name.toLowerCase()}
            </Button>
          ))}
        </p>
      ) : null}
      <ol id="curius-results" className="curius-find-list">
        {hits.map((hit, index) => {
          const isOpen = hit.id === openId;
          const save = isOpen ? openSaveData : null;
          return (
            <li
              key={hit.id}
              id={`curius-hit-${hit.id}`}
              className="curius-find-hit"
              data-active={index === active ? "true" : "false"}
              data-open={isOpen ? "true" : "false"}
            >
              <Button
                type="button"
                variant="quiet"
                className="curius-find-title"
                aria-expanded={isOpen}
                onFocus={() => setActive(index)}
                onMouseEnter={() => setActive(index)}
                onClick={() => (isOpen ? closeSave() : openSave(hit.id))}
              >
                <MarkedText text={hit.title} query={query} />
              </Button>
              <p className="curius-find-meta">
                <span className="curius-find-host">{hit.host}</span>
                {hit.createdAt ? (
                  <span className="curius-find-age">
                    {shortAge(hit.createdAt)}
                  </span>
                ) : null}
                {hit.tags.slice(0, 2).map((item) => (
                  <Button
                    key={item.slug}
                    type="button"
                    variant="quiet"
                    size="sm"
                    className="curius-find-tag curius-find-tag-inline"
                    data-active={item.slug === tag ? "true" : "false"}
                    aria-pressed={item.slug === tag}
                    onClick={() => onTag(item.slug)}
                  >
                    {item.name.toLowerCase()}
                  </Button>
                ))}
              </p>
              {!isOpen && hit.snippet ? (
                <p className="curius-find-snippet">
                  <MarkedText text={hit.snippet} query={query} />
                </p>
              ) : null}
              {isOpen ? (
                <div className="curius-find-detail">
                  <p className="curius-find-detail-meta">
                    <a
                      href={hit.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="curius-find-original"
                    >
                      original
                    </a>
                    {hit.host ? (
                      <span className="curius-find-host">{hit.host}</span>
                    ) : null}
                    {hit.createdAt ? (
                      <span className="curius-find-age">
                        {savedOn(hit.createdAt)}
                      </span>
                    ) : null}
                  </p>
                  {hit.tags.length ? (
                    <p className="curius-find-detail-tags">
                      {hit.tags.map((item) => (
                        <Button
                          key={item.slug}
                          type="button"
                          variant="quiet"
                          size="sm"
                          className="curius-find-tag"
                          data-active={item.slug === tag ? "true" : "false"}
                          aria-pressed={item.slug === tag}
                          onClick={() => onTag(item.slug)}
                        >
                          {item.name.toLowerCase()}
                        </Button>
                      ))}
                    </p>
                  ) : null}
                  {save?.notes.map((note, noteIndex) => (
                    <p key={`note-${noteIndex}`} className="curius-find-note">
                      <MarkedText text={note} query={query} />
                    </p>
                  ))}
                  {isOpen && save
                    ? save.thoughts.map((thought) => (
                        <p key={thought.id} className="curius-find-thought">
                          <a href={`/thoughts/${thought.id}`}>
                            {thought.content.trim()}
                          </a>
                        </p>
                      ))
                    : null}
                  {openPassages.map((passage, passageIndex) => (
                    <div
                      key={`passage-${passageIndex}`}
                      className="curius-find-passage"
                    >
                      {passage.text ? (
                        <p className="curius-find-highlight">
                          <MarkedText text={passage.text} query={query} />
                        </p>
                      ) : null}
                      {passage.comments.map((comment, commentIndex) => (
                        <p
                          key={`comment-${commentIndex}`}
                          className="curius-find-comment"
                        >
                          <MarkedText text={comment} query={query} />
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      {searching && hits.length === 0 ? (
        <p className="curius-find-empty">nothing here</p>
      ) : null}
    </div>
  );
}
