import { THOUGHT_MAX_LENGTH } from "@/config/constants";
import { parsePublicUrl } from "@/utils/tweets/link";

export type TweetPrefill = {
  url: string;
  title: string;
  body: string;
};

export function tweetPrefillFrom(params: {
  url?: string;
  title?: string;
  body?: string;
  text?: string;
}): TweetPrefill {
  return {
    url: parsePublicUrl(params.url ?? "") ?? "",
    title: (params.title ?? "").trim().slice(0, 300),
    body: (params.body ?? params.text ?? "").slice(0, THOUGHT_MAX_LENGTH),
  };
}

export function tweetComposePath(
  prefill: Partial<Pick<TweetPrefill, "url" | "title" | "body">>
): string {
  const params = new URLSearchParams();
  if (prefill.url) params.set("url", prefill.url);
  if (prefill.title) params.set("title", prefill.title);
  if (prefill.body) params.set("body", prefill.body);
  return params.size ? `/tweet?${params.toString()}` : "/tweet";
}

export function tweetLoginNext(prefill: TweetPrefill): string {
  return `/admin/login?next=${encodeURIComponent(tweetComposePath(prefill))}`;
}
