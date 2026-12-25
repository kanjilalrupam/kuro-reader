import { NextRequest, NextResponse } from "next/server";
import { getSourceById } from "@/lib/sources/registry";
import { parseCustomSourceHeader } from "@/lib/sources/request-helpers";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ sourceId: string; mangaId: string }> }
) {
  try {
    const { sourceId, mangaId } = await context.params;
    const source = getSourceById(sourceId, parseCustomSourceHeader(req));
    if (!source) {
      return NextResponse.json({ error: "Source not found" }, { status: 404 });
    }

    const lang = req.nextUrl.searchParams.get("lang") ?? "en";
    const details = await source.getMangaDetails(mangaId, lang);
    return NextResponse.json(details);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load manga";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}