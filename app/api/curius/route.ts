// Curius is public, mutable data. Cache successful responses at the CDN,
// rather than depending on implicit fetch defaults or caching upstream errors.
import { z } from "zod";
import { EXTERNAL_FETCH_TIMEOUT_MS } from "@/config/constants";

export const dynamic = "force-dynamic";

const curiusResponseSchema = z.object({
  links: z.array(
    z.object({
      id: z.union([z.string(), z.number()]),
      title: z.string(),
      link: z.string(),
      createdDate: z.string(),
    })
  ),
});

export async function GET() {
  try {
    const res = await fetch("https://curius.app/api/users/2790/searchLinks", {
      cache: "no-store",
      signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error("Curius request failed");
    const source = curiusResponseSchema.parse(await res.json());
    // Snippets and crawler metadata dominate the upstream payload but are
    // unused by the public list. Preserve every link and its original order.
    const data = {
      links: source.links.map(({ id, title, link, createdDate }) => ({
        id,
        title,
        link,
        createdDate,
      })),
    };
    return Response.json(
      { data },
      {
        headers: {
          "Cache-Control":
            "public, max-age=0, s-maxage=3600, stale-while-revalidate=60",
        },
      }
    );
  } catch (error) {
    // Fail closed for the visitor (502, never cached) and loud for us: a
    // Curius schema change otherwise looks like a generic outage.
    console.error("curius bookmarks failed:", error);
    return Response.json(
      { error: "Failed to fetch bookmarks" },
      {
        status: 502,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
