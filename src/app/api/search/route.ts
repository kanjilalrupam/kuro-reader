import { NextRequest, NextResponse } from "next/server";
import { enrichWithAniList } from "@/lib/anilist";
import { getSourceById, listBuiltinSources } from "@/lib/sources/registry";
import { parseCustomSourcesHeader } from "@/lib/sources/request-helpers";
import type { MangaItem } from "@/lib/types";

export interface GlobalSearchGroup {
  sourceId: string;
  sourceName: string;
  items: MangaItem[];
  error?: string;
}

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (!query) {
    return NextResponse.json({ groups: [] });
  }

  const requestedIds = req.nextUrl.searchParams
    .get("sources")
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const customManifests = parseCustomSourcesHeader(req);
  const allIds =
    requestedIds && requestedIds.length > 0
      ? requestedIds
      : [
          ...listBuiltinSources().map((s) => s.id),
          ...customManifests.map((c) => c.id),
        ];

  const groups: GlobalSearchGroup[] = await Promise.all(
    allIds.map(async (sourceId) => {
      const custom = customManifests.find((c) => c.id === sourceId) ?? null;
      const source = getSourceById(sourceId, custom);
      if (!source) {
        return {
          sourceId,
          sourceName: sourceId,
          items: [],
          error: "Source not found",
        };
      }
      try {
        const res = await source.browse({ mode: "search", query, page: 1 });
        const enriched = await enrichWithAniList(res.items.slice(0, 12), 12);
        return {
          sourceId: source.info.id,
          sourceName: source.info.name,
          items: enriched,
        };
      } catch (err) {
        return {
          sourceId: source.info.id,
          sourceName: source.info.name,
          items: [],
          error: err instanceof Error ? err.message : "Search failed",
        };
      }
    })
  );

  return NextResponse.json({ groups });
}