import { NextRequest, NextResponse } from "next/server";
import { enrichWithAniList } from "@/lib/anilist";
import { getSourceById } from "@/lib/sources/registry";
import { parseCustomSourceHeader } from "@/lib/sources/request-helpers";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ sourceId: string }> }
) {
  try {
    const { sourceId } = await context.params;
    const source = getSourceById(sourceId, parseCustomSourceHeader(req));
    if (!source) {
      return NextResponse.json({ error: "Source not found" }, { status: 404 });
    }

    const { searchParams } = req.nextUrl;
    const mode = (searchParams.get("mode") ?? "popular") as
      | "popular"
      | "latest"
      | "search";
    const query = searchParams.get("q") ?? undefined;
    const page = Number(searchParams.get("page") ?? "1") || 1;
    const lang = searchParams.get("lang") ?? undefined;

    const result = await source.browse({ mode, query, page, lang });
    const enrichedItems = await enrichWithAniList(result.items, 48);
    return NextResponse.json({ ...result, items: enrichedItems });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Browse failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}