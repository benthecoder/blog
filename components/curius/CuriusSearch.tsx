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
import { shortAge, type CuriusHit } from "@/utils/curiusSearch";

type Tag = { name: string; slug: string };

export default function CuriusSearch({
  initialQuery,
  initialTag,
  initialHits,
  tags,
}: {
  initialQuery: string;
  initialTag: string;
  initialHits: CuriusHit[];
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
  const [active, setActive] = useState(0);
  const request = useRef(0);

  function syncUrl(nextQuery: string, nextTag: string) {
    const params = new URLSearchParams();
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    if (nextTag) params.set("tag", nextTag);
    const search = params.toString();
    startTransition(() => {
      router.replace(search ? `${pathname}?${search}` : pathname, {
        scroll: false,
      });
    });
  }

  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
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
  }, []);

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
      void fetch(`/api/curius/search?${params}`)
        .then((response) => response.json())
        .then((body: { hits?: CuriusHit[] }) => {
          if (id !== request.current) return;
          setHits(body.hits ?? []);
          setActive(0);
        })
        .catch(() => {
          if (id !== request.current) return;
          setHits([]);
        });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [query, tag, initialQuery, initialTag, initialHits]);

  function onQuery(value: string) {
    setQuery(value);
    syncUrl(value, tag);
  }

  function onTag(next: string) {
    const value = next === tag ? "" : next;
    setTag(value);
    syncUrl(query, value);
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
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
        window.open(hit.url, "_blank", "noopener,noreferrer");
      }
    } else if (event.key === "Escape") {
      if (query) {
        event.preventDefault();
        onQuery("");
      } else {
        input.current?.blur();
      }
    }
  }

  const searching = Boolean(query.trim() || tag);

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
        {hits.map((hit, index) => (
          <li
            key={hit.id}
            id={`curius-hit-${hit.id}`}
            className="curius-find-hit"
            data-active={index === active ? "true" : "false"}
          >
            <a
              href={hit.url}
              target="_blank"
              rel="noopener noreferrer"
              className="curius-find-title"
              onFocus={() => setActive(index)}
              onMouseEnter={() => setActive(index)}
            >
              {hit.title}
            </a>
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
            {hit.snippet ? (
              <p className="curius-find-snippet">{hit.snippet}</p>
            ) : null}
          </li>
        ))}
      </ol>
      {searching && hits.length === 0 ? (
        <p className="curius-find-empty">nothing here</p>
      ) : null}
    </div>
  );
}
