"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { play } from "cuelume";

// Fetched at most once per page load, then reused for every subsequent press.
let slugsPromise: Promise<string[]> | null = null;
let preparedSlug: string | null = null;

function pickRandomSlug(
  slugs: string[],
  exclude?: string | null
): string | null {
  if (!slugs.length) return null;
  if (slugs.length === 1) return slugs[0] ?? null;
  for (let i = 0; i < 4; i++) {
    const candidate = slugs[Math.floor(Math.random() * slugs.length)] ?? null;
    if (candidate && candidate !== exclude) return candidate;
  }
  return slugs[0] ?? null;
}

function loadSlugs(): Promise<string[]> {
  slugsPromise ??= fetch("/api/post-slugs")
    .then(async (res) => {
      if (!res.ok) throw new Error("Failed to load post slugs");
      const data: { slugs?: unknown } | null = await res.json();
      if (
        !Array.isArray(data?.slugs) ||
        !data.slugs.every((slug) => typeof slug === "string" && slug.length > 0)
      ) {
        throw new Error("Invalid post slug response");
      }
      return data.slugs as string[];
    })
    .catch((err) => {
      slugsPromise = null; // let the next press retry
      throw err;
    });
  return slugsPromise;
}

async function prepareNextRandom(
  router: ReturnType<typeof useRouter>,
  exclude?: string | null
) {
  const slugs = await loadSlugs();
  const next = pickRandomSlug(slugs, exclude);
  if (!next) return;
  preparedSlug = next;
  router.prefetch(`/posts/${next}`);
}

async function goRandom(router: ReturnType<typeof useRouter>) {
  play("sparkle");
  window.dispatchEvent(new CustomEvent("random-spin"));
  const target = preparedSlug ?? pickRandomSlug(await loadSlugs());
  if (!target) return;
  preparedSlug = null;
  router.push(`/posts/${target}`);
  void prepareNextRandom(router, target).catch((error) => {
    console.warn("Random post prefetch failed:", error);
  });
}

export function useRandomPost() {
  const router = useRouter();
  const navigating = useRef(false);

  useEffect(() => {
    function warm() {
      if (preparedSlug) return;
      void prepareNextRandom(router).catch((error) => {
        console.warn("Random post prefetch failed:", error);
      });
    }

    function trigger() {
      if (navigating.current) return;
      navigating.current = true;
      void goRandom(router)
        .catch((error) =>
          console.error("Random post navigation failed:", error)
        )
        .finally(() => {
          navigating.current = false;
        });
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== "r" || e.metaKey || e.ctrlKey || e.altKey)
        return;
      if (
        document.querySelector(
          "dialog[open], [aria-modal='true'], .photo-site, .places-explorer"
        )
      )
        return;
      const target = e.target as HTMLElement;
      const tag = target.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target.isContentEditable
      )
        return;
      trigger();
    }

    function onDiceClick() {
      trigger();
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("random-dice-click", onDiceClick);
    window.addEventListener("random-dice-warm", warm);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("random-dice-click", onDiceClick);
      window.removeEventListener("random-dice-warm", warm);
    };
  }, [router]);
}
