import { NextRequest, NextResponse } from "next/server";
import { getSourceById } from "@/lib/sources/registry";
import { parseCustomSourceHeader } from "@/lib/sources/request-helpers";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ sourceId: string; chapterId: string }> }
) {
  try {
    const { sourceId, chapterId } = await context.params;
    const source = getSourceById(sourceId, parseCustomSourceHeader(req));
    if (!source) {
      return NextResponse.json({ error: "Source not found" }, { status: 404 });
    }

    const pages = await source.getChapterPages(chapterId);
    return NextResponse.json({ pages });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load chapter";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}