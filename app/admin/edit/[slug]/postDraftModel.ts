import type { z } from "zod";
import type { draftFrontmatterSchema } from "@/utils/content/schemas";
import { DEFAULT_POST_TEMPLATE } from "../post-template";

// The pure decisions behind usePostDraft: no React, no fetch, no storage.
// The hook keeps the effects and asks these functions what to do.

type DraftFrontmatter = z.infer<typeof draftFrontmatterSchema>;

/** `YYYY-MM-DD` shifted by whole local days, across month and year ends. */
export function shiftDate(base: string, days: number): string {
  const [year = NaN, month = NaN, day = NaN] = base.split("-").map(Number);
  const d = new Date(year, month - 1, day);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** A new day's local Date and the "Jan 2, 2026" text its frontmatter uses. */
export function newPostDate(dateParam: string): {
  dateObj: Date;
  formattedDate: string;
} {
  const [year = "", month = "", day = ""] = dateParam.split("-");
  const dateObj = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
  const formattedDate = dateObj.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return { dateObj, formattedDate };
}

/** The blank daily template with its date filled in. */
export function blankTemplate(formattedDate: string): string {
  return DEFAULT_POST_TEMPLATE.replace("date:", `date: ${formattedDate}`);
}

/**
 * The file name a new post is saved under: DDMMYY for a day, or a timestamp
 * for an undated new post. Existing posts keep their slug.
 */
export function saveSlug({
  slug,
  isNew,
  dateParam,
  nowMs,
}: {
  slug: string;
  isNew: boolean;
  dateParam: string | null;
  nowMs: number;
}): string {
  if (!isNew) return slug;
  if (!dateParam) return `${nowMs}`;
  const [year = "", month = "", day = ""] = dateParam.split("-");
  return `${day}${month}${year.substring(2)}`;
}

/** Neighbours of `slug` in the admin post order; null at either end. */
export function adjacentSlugs(
  order: readonly string[],
  slug: string
): { prevSlug: string | null; nextSlug: string | null } {
  const index = order.indexOf(slug);
  return {
    prevSlug: index > 0 ? (order[index - 1] ?? null) : null,
    nextSlug: index < order.length - 1 ? (order[index + 1] ?? null) : null,
  };
}

export type LoadedPost = {
  content: string;
  title?: string;
  subtitle?: string;
  format?: string;
  date: string;
  updated?: string;
  tags?: string;
};

/** Frontmatter, in key order, for a post or essay opened from disk. */
export function loadedFrontmatter(
  data: LoadedPost,
  isEssay: boolean
): Record<string, unknown> {
  return isEssay
    ? {
        title: data.title,
        subtitle: data.subtitle,
        ...(data.format ? { format: data.format } : {}),
        date: data.date,
        ...(data.updated ? { updated: data.updated } : {}),
        ...(data.tags ? { tags: data.tags } : {}),
      }
    : {
        title: data.title,
        ...(data.format ? { format: data.format } : {}),
        tags: data.tags,
        date: data.date,
      };
}

/** The save-post body for parsed editor text. */
export function saveRequestBody({
  frontmatter,
  content,
  slug,
  isNew,
  isEssay,
  fallbackDate,
}: {
  frontmatter: DraftFrontmatter;
  content: string;
  slug: string;
  isNew: boolean;
  isEssay: boolean;
  /** The loaded date, used when the frontmatter date is blank. */
  fallbackDate: string;
}) {
  return {
    slug,
    title: (frontmatter.title ?? "").trim(),
    tags: (frontmatter.tags ?? "").trim(),
    ...(frontmatter.format != null ? { format: frontmatter.format } : {}),
    date: (frontmatter.date || fallbackDate).trim(),
    content,
    isNew,
    ...(isEssay
      ? {
          kind: "essay" as const,
          subtitle: (frontmatter.subtitle ?? "").trim(),
          updated: frontmatter.updated ?? "",
        }
      : {}),
  };
}

/** Autosave runs only for saved drafts with new text, when nothing is busy. */
export function autosaveDue(state: {
  isNew: boolean;
  isDraft: boolean;
  hasUnsavedChanges: boolean;
  busy: boolean;
  markdown: string;
  lastTried: string | null;
}): boolean {
  if (state.isNew || !state.isDraft || !state.hasUnsavedChanges) return false;
  if (state.busy) return false;
  return state.lastTried !== state.markdown;
}
