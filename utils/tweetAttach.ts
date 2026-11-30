import { parsePublicUrl } from "@/utils/tweets/link";

function stripTrailingPunct(value: string): string {
  return value.replace(/[.,;:!?)]+$/g, "");
}

/** The first public http(s) URL in a pasted or typed string. */
export function firstPublicUrl(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const direct = parsePublicUrl(stripTrailingPunct(trimmed));
  if (direct) return direct;
  const match = trimmed.match(/https?:\/\/[^\s<>"')\]]+/i);
  if (!match) return null;
  return parsePublicUrl(stripTrailingPunct(match[0]));
}

/** True when the text is just a URL, maybe with wrapping punctuation. */
export function isBarePublicUrl(text: string): boolean {
  const url = firstPublicUrl(text);
  if (!url) return false;
  const compact = stripTrailingPunct(text.trim().replace(/^[<(]+/, ""));
  return parsePublicUrl(compact) !== null && firstPublicUrl(compact) === url;
}
