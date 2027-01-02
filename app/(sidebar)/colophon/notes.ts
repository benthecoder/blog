/**
 * Benedict's own words for the top of /colophon.
 *
 * Both are left empty on purpose: the page renders the opening only when
 * `opening` has paragraphs, and the principles section only when
 * `principles` has entries. Add markdown-free plain strings here.
 */

/** Paragraphs shown between the title and "functionality". */
export const opening: readonly string[] = [];

/** Each principle becomes a small heading and its paragraphs. */
export const principles: readonly {
  title: string;
  paragraphs: readonly string[];
}[] = [];
