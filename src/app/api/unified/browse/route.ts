import { NextRequest, NextResponse } from "next/server";
import { enrichWithAniList } from "@/lib/anilist";
import { getSourceById, listBuiltinSources } from "@/lib/sources/registry";
import { parseCustomSourcesHeader } from "@/lib/sources/request-helpers";
import type { MangaItem } from "@/lib/types";

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, "")
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]+/g, " ")
    .trim();
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const mode = (searchParams.get("mode") ?? "popular") as
      | "popular"
      | "latest"
      | "search";
    const query = searchParams.get("q")?.trim() || undefined;
    const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
    const typeFilter = (searchParams.get("type") ?? "all").toLowerCase();

    const customManifests = parseCustomSourcesHeader(req);
    const allIds = [
      ...listBuiltinSources().map((s) => s.id),
      ...customManifests.map((c) => c.id),
    ];

    const groupIds = allIds.filter((id) => id.startsWith("group-"));
    const customIds = customManifests.map((c) => c.id);

    // Select primary catalog + rotating slice of active group feeds to avoid upstream 429s
    const groupSliceStart = ((page - 1) * 4) % Math.max(1, groupIds.length);
    const rotatedGroups = [
      ...groupIds.slice(groupSliceStart, groupSliceStart + 4),
      ...groupIds.slice(
        0,
        Math.max(0, 4 - (groupIds.length - groupSliceStart))
      ),
    ];

    let sourceIdsToQuery: string[];
    if (typeFilter === "manhwa") {
      sourceIdsToQuery = [
        "mangadex-manhwa",
        ...(mode === "latest" ? rotatedGroups : []),
        "weebcentral",
        "webtoons",
        "suwayomi",
        "kuro-showcase",
        ...customIds,
      ];
    } else if (typeFilter === "manga") {
      sourceIdsToQuery = [
        "mangadex-manga",
        ...(mode === "latest" ? rotatedGroups : []),
        "weebcentral",
        "webtoons",
        "suwayomi",
        "kuro-showcase",
        ...customIds,
      ];
    } else if (typeFilter === "manhua") {
      sourceIdsToQuery = [
        "mangadex-manhua",
        ...(mode === "latest" ? rotatedGroups : []),
        ...customIds,
      ];
    } else {
      sourceIdsToQuery = [
        "mangadex",
        "mangadex-manhwa",
        ...(mode === "latest" ? rotatedGroups : groupIds.slice(0, 3)),
        "weebcentral",
        "webtoons",
        "suwayomi",
        "kuro-showcase",
        ...customIds,
      ];
    }

    const uniqueIds = Array.from(new Set(sourceIdsToQuery));

    const results = await Promise.all(
      uniqueIds.map(async (sourceId) => {
        const custom = customManifests.find((c) => c.id === sourceId) ?? null;
        const src = getSourceById(sourceId, custom);
        if (!src) return { items: [] as MangaItem[], hasNextPage: false };
        try {
          return await src.browse({ mode, query, page });
        } catch {
          return { items: [] as MangaItem[], hasNextPage: false };
        }
      })
    );

    const seenKeys = new Set<string>();
    const merged: MangaItem[] = [];
    let hasNextPage = false;

    for (const res of results) {
      if (res.hasNextPage) hasNextPage = true;
      for (const item of res.items) {
        if (typeFilter === "manhwa" && !item.isWebtoon) continue;
        if (typeFilter === "manga" && item.isWebtoon) continue;

        const norm = normalizeTitle(item.title) || `${item.sourceId}:${item.id}`;
        if (seenKeys.has(norm)) continue;
        seenKeys.add(norm);
        merged.push(item);
      }
    }

    const enriched = await enrichWithAniList(merged, 48);
    return NextResponse.json({
      items: enriched,
      hasNextPage,
      page,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unified browse failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}