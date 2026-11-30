import { searchCuriusLibrary } from "@/utils/curiusLibrary";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = url.searchParams.get("q") ?? "";
  const tag = url.searchParams.get("tag") ?? "";
  try {
    const { hits } = await searchCuriusLibrary(query, tag, 30);
    return Response.json(
      { hits },
      {
        headers: {
          "Cache-Control":
            "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
        },
      }
    );
  } catch {
    return Response.json(
      { error: "couldn't search right now", hits: [] },
      {
        status: 502,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
