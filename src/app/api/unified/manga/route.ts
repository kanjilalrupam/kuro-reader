import { NextRequest, NextResponse } from "next/server";
import { fetchAniListById, fetchAniListInfo } from "@/lib/anilist";
import { getSourceById, listBuiltinSources } from "@/lib/sources/registry";
import { parseCustomSourcesHeader } from "@/lib/sources/request-helpers";
import type {
  ChapterVariant,
  LinkedSourceMatch,
  MangaDetails,
  UnifiedChapterGroup,
  UnifiedMangaResponse,
} from "@/lib/types";

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, "")
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]+/g, " ")
    .trim();
}

function isTitleMatch(a: string, b: string): boolean {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 6 && nb.length >= 6 && (na.includes(nb) || nb.includes(na))) {
    return true;
  }
  return false;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const sourceId = searchParams.get("sourceId");
    const mangaId = searchParams.get("mangaId");
    const lang = searchParams.get("lang") ?? "en";

    if (!sourceId || !mangaId) {
      return NextResponse.json(
        { error: "Missing sourceId or mangaId" },
        { status: 400 }
      );
    }

    const customManifests = parseCustomSourcesHeader(req);
    const primaryCustom =
      customManifests.find((c) => c.id === sourceId) ?? null;
    const primarySource = sourceId === "anilist" ? null : getSourceById(sourceId, primaryCustom);
    let primaryDetails: MangaDetails;
    if (sourceId === "anilist") {
      const ani = await fetchAniListById(Number(mangaId));
      if (!ani) {
        return NextResponse.json({ error: "AniList series not found" }, { status: 404 });
      }
      primaryDetails = {
        id: mangaId,
        sourceId: "anilist",
        title: ani.title,
        altTitles: ani.altTitles,
        coverUrl: ani.coverUrl,
        description: "Imported from AniList.",
        chapters: [],
      };
    } else {
      if (!primarySource) {
        return NextResponse.json(
          { error: "Primary source not found" },
          { status: 404 }
        );
      }
      primaryDetails = await primarySource.getMangaDetails(mangaId, lang);
    }

    const requestedIds = searchParams
      .get("sources")
      ?.split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const allSourceIds =
      requestedIds && requestedIds.length > 0
        ? requestedIds
        : [
            ...listBuiltinSources().map((s) => s.id),
            ...customManifests.map((c) => c.id),
          ];

    // Match across other enabled sources (avoid duplicate MangaDex vs MangaDex-Manhwa if same underlying mangaId)
    const otherSourceIds = allSourceIds.filter((id) => id !== sourceId);
    const aniExtra = sourceId === "anilist" ? null : await fetchAniListInfo(primaryDetails.title);
    const candidateTitles = Array.from(
      new Set([
        ...(aniExtra?.title ? [aniExtra.title] : []),
        ...(aniExtra?.romajiTitle ? [aniExtra.romajiTitle] : []),
        primaryDetails.title,
        ...(primaryDetails.altTitles ?? []),
        ...(aniExtra?.altTitles ?? []),
      ])
    );

    const otherMatches = await Promise.all(
      otherSourceIds.map(async (otherId): Promise<{
        sourceName: string;
        details: MangaDetails;
      } | null> => {
        const custom = customManifests.find((c) => c.id === otherId) ?? null;
        const src = getSourceById(otherId, custom);
        if (!src) return null;

        try {
          const searchRes = await src.browse({
            mode: "search",
            query: primaryDetails.title,
            page: 1,
          });
          const matched = searchRes.items.find((item) =>
            candidateTitles.some((t) => isTitleMatch(t, item.title))
          );
          if (!matched) return null;
          // Skip if it's the exact same MangaDex UUID
          if (
            matched.id === mangaId &&
            sourceId.startsWith("mangadex") &&
            otherId.startsWith("mangadex")
          ) {
            return null;
          }
          const details = await src.getMangaDetails(matched.id, lang);
          return { sourceName: src.info.name, details };
        } catch {
          return null;
        }
      })
    );

    const linkedSources: LinkedSourceMatch[] = [
      {
        sourceId: (primarySource?.info.id ?? "anilist"),
        sourceName: (primarySource?.info.name ?? "AniList"),
        mangaId: primaryDetails.id,
        title: primaryDetails.title,
        chapterCount: primaryDetails.chapters.length,
      },
    ];

    const allVariants: ChapterVariant[] = primaryDetails.chapters.map((ch) => ({
      id: ch.id,
      mangaId: primaryDetails.id,
      sourceId: (primarySource?.info.id ?? "anilist"),
      sourceName: (primarySource?.info.name ?? "AniList"),
      title: ch.title,
      chapterNumber: ch.chapterNumber,
      lang: ch.lang,
      scanlator: ch.scanlator,
      publishedAt: ch.publishedAt,
      pagesCount: ch.pagesCount,
    }));

    for (const match of otherMatches) {
      if (!match) continue;
      linkedSources.push({
        sourceId: match.details.sourceId,
        sourceName: match.sourceName,
        mangaId: match.details.id,
        title: match.details.title,
        chapterCount: match.details.chapters.length,
      });
      for (const ch of match.details.chapters) {
        allVariants.push({
          id: ch.id,
          mangaId: match.details.id,
          sourceId: match.details.sourceId,
          sourceName: match.sourceName,
          title: ch.title,
          chapterNumber: ch.chapterNumber,
          lang: ch.lang,
          scanlator: ch.scanlator,
          publishedAt: ch.publishedAt,
          pagesCount: ch.pagesCount,
        });
      }
    }

    // Group variants by chapterNumber (or unique id for oneshots/unnumbered)
    const groupMap = new Map<string, UnifiedChapterGroup>();
    const seenVariantKeys = new Set<string>();

    for (const variant of allVariants) {
      const dedupeKey = `${variant.sourceId}:${variant.id}`;
      if (seenVariantKeys.has(dedupeKey)) continue;
      seenVariantKeys.add(dedupeKey);

      const groupKey =
        variant.chapterNumber !== null
          ? `ch-${variant.chapterNumber}`
          : `id-${variant.sourceId}-${variant.id}`;
      const label =
        variant.chapterNumber !== null
          ? `Ch. ${variant.chapterNumber}`
          : variant.title;

      const existing = groupMap.get(groupKey);
      if (existing) {
        existing.variants.push(variant);
      } else {
        groupMap.set(groupKey, {
          key: groupKey,
          chapterNumber: variant.chapterNumber,
          label,
          variants: [variant],
        });
      }
    }

    const groups = Array.from(groupMap.values()).sort((a, b) => {
      const na = a.chapterNumber ?? -1;
      const nb = b.chapterNumber ?? -1;
      return nb - na;
    });

    const payload: UnifiedMangaResponse = {
      primary: primaryDetails,
      linkedSources,
      groups,
    };

    return NextResponse.json(payload);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load unified manga";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}