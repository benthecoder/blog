import { loadCuriusSave } from "@/utils/curiusLibrary";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!id.trim()) {
    return Response.json({ error: "missing id" }, { status: 400 });
  }
  try {
    const save = await loadCuriusSave(id);
    if (!save) {
      return Response.json({ error: "not found" }, { status: 404 });
    }
    return Response.json(
      { save },
      {
        headers: {
          "Cache-Control":
            "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
        },
      }
    );
  } catch {
    return Response.json({ error: "couldn't load that save" }, { status: 502 });
  }
}
