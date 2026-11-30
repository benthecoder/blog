import { getPostContent } from "@/utils/content/posts";
import { parseRows, tweetRowSchema } from "@/utils/thoughts";
import { matchesFormat } from "@/utils/content/formats";
import type { PostMetadata } from "@/types/post";
import { connectDatabase } from "@/utils/db";

const byDate = (a: PostMetadata, b: PostMetadata) =>
  new Date(a.date).getTime() - new Date(b.date).getTime();

function inRange(p: PostMetadata, since: Date, until: Date): boolean {
  const d = new Date(p.date);
  return d >= since && d < until;
}

function select(
  posts: PostMetadata[],
  since: Date,
  until: Date,
  keep: (p: PostMetadata) => boolean
): PostMetadata[] {
  return posts.filter((p) => inRange(p, since, until) && keep(p)).sort(byDate);
}

// These take the post list so a run parses the posts directory once.

/** `journal` posts in range, excluding the sunday links series. */
export const journalPosts = (posts: PostMetadata[], since: Date, until: Date) =>
  select(
    posts,
    since,
    until,
    (p) =>
      matchesFormat(p, "journal") &&
      p.format !== "links" &&
      !/^sunday links\b/i.test(p.title)
  );

export const sundayLinksPosts = (
  posts: PostMetadata[],
  since: Date,
  until: Date
) => select(posts, since, until, (p) => /^sunday links/i.test(p.title));

export const monthlyPosts = (posts: PostMetadata[], since: Date, until: Date) =>
  select(posts, since, until, (p) => /^highlights\b/i.test(p.title));

/** Bullets under the `read` / `watch` headings at the foot of a weekly post. */
export function parseFooter(content: string, heading: "read" | "watch") {
  const out: string[] = [];
  let active = false;
  for (const line of content.split("\n")) {
    const h = line.trim().toLowerCase();
    if (h === "read" || h === "watch") {
      active = h === heading;
    } else if (active && /^- \S/.test(line)) {
      out.push(line.trim());
    }
  }
  return out;
}

export function footerLines(slug: string, heading: "read" | "watch") {
  return parseFooter(getPostContent(slug).content, heading);
}

/** Plain thoughts (no link) in range, oldest first. */
export async function thoughts(
  since: Date,
  until: Date
): Promise<{ at: Date; text: string }[]> {
  // Local digest script: no request to protect, so no deadline.
  const sql = connectDatabase({ timeoutMs: null });
  const rows = parseRows(
    tweetRowSchema.pick({ content: true, created_at: true }),
    await sql`
      SELECT content, created_at FROM tweets
      WHERE link IS NULL
        AND created_at >= ${since.toISOString()}
        AND created_at < ${until.toISOString()}
      ORDER BY created_at
    `,
    "digest thoughts"
  );
  return rows.map((r) => ({ at: r.created_at, text: r.content }));
}
