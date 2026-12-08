"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLatestSearch } from "@/components/hooks/useLatestSearch";
import { loadLocalSearch } from "@/utils/loadLocalSearch";
import type { LocalSearch } from "@/utils/localSearch";
import type { SearchType } from "@/types/search";
import type { ChunkType } from "@/types/chunks";
import { getSnippet, highlightText } from "@/components/search/searchHelpers";
import { highlightMatcher, searchTerms } from "@/utils/searchTerms";
import SearchFilters from "@/components/search/SearchFilters";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { textFragment } from "@/utils/searchTextFragment";
import { isZen, matchesZenQuery, toggleZen, zenAvailable } from "@/utils/zen";

// One row of the listbox: the marker sits in a reserved gutter so the text
// never shifts when the selection moves.
function Option({
  id,
  selected,
  onActivate,
  onClick,
  className,
  children,
}: {
  id: string;
  selected: boolean;
  onActivate: () => void;
  onClick: () => void;
  className: string;
  children: ReactNode;
}) {
  return (
    // Each option is named by its button's text content.
    // oxlint-disable-next-line jsx-a11y/control-has-associated-label
    <div id={id} role="option" aria-selected={selected} className={className}>
      <button
        className="flex w-full py-3 text-left focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2"
        onFocus={onActivate}
        onMouseEnter={onActivate}
        onClick={onClick}
      >
        <span
          aria-hidden="true"
          className={cx(
            "w-3 shrink-0",
            selected && "my-1 border-l border-primary"
          )}
        />
        <span className="min-w-0 flex-1 md:pr-6">{children}</span>
      </button>
    </div>
  );
}

export default function SearchExplorer({
  onNavigate,
}: {
  onNavigate: () => void;
}) {
  const [query, setQuery] = useState("");
  const [searchType, setSearchType] = useState<SearchType>("keyword");
  const [chunkType, setChunkType] = useState<ChunkType | "">("");
  const [engine, setEngine] = useState<LocalSearch | null>(null);
  const [indexError, setIndexError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [active, setActive] = useState(0);
  const remote = useLatestSearch();
  const { execute, cancel } = remote;
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const id = useId();
  const local = searchType === "keyword" && !chunkType;
  const keywords = searchTerms(query);
  const matcher = highlightMatcher(keywords);

  useEffect(() => {
    let disposed = false;
    loadLocalSearch()
      .then((search) => {
        if (!disposed) {
          setEngine(() => search);
          setIndexError(false);
        }
      })
      .catch(() => {
        if (!disposed) setIndexError(true);
      });
    return () => {
      disposed = true;
    };
  }, [retry]);

  useEffect(() => {
    cancel();
    if (local || !query.trim()) return;
    const timer = setTimeout(() => {
      void execute({ query, searchType, chunkType });
    }, 200);
    return () => {
      clearTimeout(timer);
      cancel();
    };
  }, [query, searchType, chunkType, local, execute, cancel]);

  const results = useMemo(() => {
    const found = local ? (engine?.(query) ?? []) : remote.results;
    return found.filter(
      (result, index) =>
        found.findIndex((entry) => entry.post_slug === result.post_slug) ===
        index
    );
  }, [local, engine, query, remote.results]);
  // "Zen mode" is listed above the posts once you type its name, on a post
  // wide enough for it to do anything. It is a row like any other, so the
  // arrows and Enter already know how to reach it.
  const zenRow = zenAvailable(pathname) && matchesZenQuery(query) ? 1 : 0;
  const rowCount = zenRow + results.length;
  const selectedIndex = rowCount ? Math.min(active, rowCount - 1) : -1;
  const zenSelected = zenRow === 1 && selectedIndex === 0;
  const selected = zenSelected ? undefined : results[selectedIndex - zenRow];

  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
    if (previewRef.current) previewRef.current.scrollTop = 0;
  }, [selectedIndex, query]);

  const zenTitle = zenRow && isZen() ? "Exit zen mode" : "Zen mode";
  const toggleZenMode = () => {
    onNavigate?.();
    toggleZen();
  };
  const navigate = (result = selected) => {
    if (!result) return;
    onNavigate?.();
    const fragment = textFragment(result.content, keywords, result.chunk_type);
    const href = `/posts/${encodeURIComponent(result.post_slug)}`;
    // Text fragments require a document navigation to highlight the passage.
    if (fragment) window.location.assign(href + fragment);
    else router.push(href);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onNavigate?.();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActive(
        Math.max(
          0,
          Math.min(
            selectedIndex + (event.key === "ArrowDown" ? 1 : -1),
            rowCount - 1
          )
        )
      );
    } else if (event.key === "Enter" && (zenSelected || selected)) {
      event.preventDefault();
      if (zenSelected) toggleZenMode();
      else navigate();
    }
  };
  const loading =
    query.trim() && (local ? !engine && !indexError : remote.isLoading);
  const error = local ? indexError : remote.error;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col wrap-anywhere text-primary">
      <div className="flex items-stretch">
        <span aria-hidden="true" className="w-3 shrink-0" />
        <div className="flex min-w-0 flex-1 items-baseline gap-3 border-b border-line focus-within:border-primary">
          <input
            ref={inputRef}
            // Focus is intentional for the user-invoked search dialog.
            autoFocus
            maxLength={500}
            type="text"
            inputMode="search"
            role="combobox"
            aria-label="Search posts"
            aria-autocomplete="list"
            aria-expanded={rowCount > 0}
            aria-controls={`${id}-results`}
            aria-activedescendant={
              selectedIndex >= 0 ? `${id}-${selectedIndex}` : undefined
            }
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="search anything…"
            className="w-full min-w-0 bg-transparent py-3 text-base text-primary outline-hidden placeholder:text-meta md:text-lg"
          />
          <span
            aria-hidden="true"
            className="hidden shrink-0 text-xs text-meta pointer-fine:inline"
          >
            esc
          </span>
          <Button
            variant="quiet"
            size="inline"
            onClick={onNavigate}
            className="pointer-fine:hidden min-w-11 shrink-0 justify-end self-center text-meta hover:text-primary"
          >
            close
          </Button>
        </div>
      </div>
      <div className="flex shrink-0 items-baseline">
        <span aria-hidden="true" className="w-3 shrink-0" />
        <div className="flex min-w-0 flex-1 items-baseline justify-between gap-3 py-2 text-xs text-meta">
          <span role="status" aria-live="polite">
            {loading
              ? "loading search…"
              : query.trim()
                ? `${results.length === 30 ? "top " : ""}${results.length} ${results.length === 1 ? "result" : "results"}`
                : "search posts, ideas, or #tags"}
          </span>
          <details className="relative">
            <summary className="focus-ring min-h-11 min-w-11 cursor-pointer list-none content-center touch-manipulation hover:text-primary sm:pointer-fine:min-h-6 sm:pointer-fine:min-w-6 [&::-webkit-details-marker]:hidden">
              {local ? "options" : `${searchType} · options`}
            </summary>
            <div className="absolute right-0 top-full z-10 mt-2 w-72 border border-line bg-surface p-4">
              <SearchFilters
                searchType={searchType}
                selectedChunkType={chunkType}
                onSearchTypeChange={(type) => {
                  cancel();
                  setSearchType(type);
                  setActive(0);
                }}
                onChunkTypeChange={(type) => {
                  cancel();
                  setChunkType(type);
                  setActive(0);
                }}
                onClearFilters={() => setChunkType("")}
              />
            </div>
          </details>
        </div>
      </div>
      {error ? (
        <p role="alert" className="py-5 text-sm text-meta">
          Search unavailable.{" "}
          <button
            className="focus-ring inline-flex min-h-11 items-center touch-manipulation text-link underline underline-offset-2"
            onClick={() => {
              if (local) {
                setIndexError(false);
                setRetry((value) => value + 1);
              } else void execute({ query, searchType, chunkType });
            }}
          >
            try again
          </button>
        </p>
      ) : rowCount > 0 ? (
        <div className="grid min-h-0 min-w-0 flex-1 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.65fr)]">
          {/* Combobox pattern: focus stays in the input, which points here via
              aria-activedescendant, so the listbox itself is not focusable. */}
          {/* oxlint-disable-next-line jsx-a11y/interactive-supports-focus */}
          <div
            ref={listRef}
            onKeyDown={onKeyDown}
            role="listbox"
            aria-label="Search results"
            id={`${id}-results`}
            className="search-pane min-w-0 overflow-y-auto overscroll-contain pb-16"
          >
            {zenRow === 1 && (
              <Option
                id={`${id}-0`}
                selected={zenSelected}
                onActivate={() => setActive(0)}
                onClick={toggleZenMode}
                className="border-b border-line"
              >
                <h2 className="text-base leading-snug">{zenTitle}</h2>
              </Option>
            )}
            {results.map((result, resultIndex) => {
              const index = resultIndex + zenRow;
              return (
                <Option
                  key={result.post_slug}
                  id={`${id}-${index}`}
                  selected={selectedIndex === index}
                  onActivate={() => setActive(index)}
                  onClick={() => navigate(result)}
                  className="border-b border-line last:border-b-0"
                >
                  <h2 className="text-base leading-snug break-words">
                    {highlightText(result.post_title, matcher)}
                  </h2>
                  <p className="mt-1 text-xs text-meta leading-relaxed line-clamp-2">
                    {highlightText(
                      getSnippet(result.content, matcher, 120),
                      matcher
                    )}
                  </p>
                </Option>
              );
            })}
          </div>
          {zenSelected && (
            <article
              ref={previewRef}
              aria-label="Zen mode"
              className="search-pane hidden min-w-0 overflow-y-auto overscroll-contain pb-16 md:block md:border-l md:border-line md:pl-8"
            >
              <h2 className="text-2xl leading-tight">{zenTitle}</h2>
              <p className="mt-5 text-sm leading-relaxed">
                hides the sidebar, the contents and the margin notes, so only
                the post is left. press z to switch it on or off, or esc to
                leave.
              </p>
            </article>
          )}
          {selected && (
            <article
              ref={previewRef}
              aria-label="Post preview"
              className="search-pane hidden min-w-0 overflow-y-auto overscroll-contain pb-16 md:block md:border-l md:border-line md:pl-8"
            >
              <h2 className="text-2xl leading-tight break-words">
                {highlightText(selected.post_title, matcher)}
              </h2>
              {selected.published_date && (
                <p className="mt-2 text-xs text-meta">
                  {new Date(selected.published_date).toLocaleDateString(
                    "en-US",
                    {
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                      timeZone: "UTC",
                    }
                  )}
                </p>
              )}
              {selected.tags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-meta">
                  {selected.tags.map((tag) => (
                    <span key={tag}>#{tag}</span>
                  ))}
                </div>
              )}
              <div className="mt-5 whitespace-pre-wrap break-words text-sm leading-relaxed">
                {highlightText(
                  getSnippet(selected.content, matcher, 5000),
                  matcher
                )}
              </div>
              <button
                onClick={() => navigate()}
                className="focus-ring mt-6 min-h-11 touch-manipulation text-sm text-link hover:underline"
              >
                read post →
              </button>
            </article>
          )}
        </div>
      ) : !loading && query.trim() ? (
        <p className="py-6 text-sm text-meta">no posts found for “{query}”</p>
      ) : null}
    </div>
  );
}
