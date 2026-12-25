import type {
  BrowseParams,
  BrowseResult,
  Chapter,
  MangaDetails,
  MangaItem,
  PageItem,
  SourceInfo,
} from "../types";
import { type MangaSource, normalizeStatus, proxyImageUrl } from "./base";

const MANGADEX_API = "https://api.mangadex.org";
const MANGADEX_UPLOADS = "https://uploads.mangadex.org";
const HEADERS = {
  "User-Agent": "KuroReader/1.0 (https://github.com/kuro-reader)",
  Accept: "application/json",
};

interface MangaDexRelationship {
  id: string;
  type: string;
  attributes?: Record<string, unknown>;
}

interface MangaDexManga {
  id: string;
  attributes: {
    title: Record<string, string>;
    altTitles?: Array<Record<string, string>>;
    description?: Record<string, string>;
    originalLanguage?: string;
    status?: string;
    year?: number | null;
    contentRating?: string;
    tags?: Array<{
      id: string;
      attributes: {
        name: Record<string, string>;
        group?: string;
      };
    }>;
  };
  relationships: MangaDexRelationship[];
}

interface MangaDexChapter {
  id: string;
  attributes: {
    title?: string | null;
    chapter?: string | null;
    volume?: string | null;
    translatedLanguage: string;
    publishAt?: string;
    readableAt?: string;
    pages?: number;
    externalUrl?: string | null;
  };
  relationships: MangaDexRelationship[];
}

function pickLocalizedText(
  map: Record<string, string> | undefined,
  fallback = ""
): string {
  if (!map) return fallback;
  return (
    map.en ||
    map["ja-ro"] ||
    map["ko-ro"] ||
    map.ja ||
    map.ko ||
    Object.values(map)[0] ||
    fallback
  );
}

function extractCoverUrl(manga: MangaDexManga): string {
  const coverRel = manga.relationships.find((r) => r.type === "cover_art");
  const fileName = coverRel?.attributes?.fileName as string | undefined;
  if (!fileName) return "";
  return proxyImageUrl(
    `${MANGADEX_UPLOADS}/covers/${manga.id}/${fileName}.512.jpg`
  );
}

function extractAuthor(manga: MangaDexManga): string | undefined {
  const authorRel = manga.relationships.find((r) => r.type === "author");
  return authorRel?.attributes?.name as string | undefined;
}

function extractArtist(manga: MangaDexManga): string | undefined {
  const artistRel = manga.relationships.find((r) => r.type === "artist");
  return artistRel?.attributes?.name as string | undefined;
}

function mapMangaItem(manga: MangaDexManga, sourceId: string): MangaItem {
  const tags =
    manga.attributes.tags
      ?.map((t) => pickLocalizedText(t.attributes?.name))
      .filter(Boolean) ?? [];
  const origLang = manga.attributes.originalLanguage;
  const isWebtoon =
    origLang === "ko" ||
    origLang === "zh" ||
    origLang === "zh-hk" ||
    tags.some((t) => t.toLowerCase() === "long strip" || t.toLowerCase() === "web comic");

  return {
    id: manga.id,
    sourceId,
    title: pickLocalizedText(manga.attributes.title, "Untitled"),
    coverUrl: extractCoverUrl(manga),
    author: extractAuthor(manga),
    status: normalizeStatus(manga.attributes.status),
    tags: tags.slice(0, 6),
    isWebtoon,
  };
}

export class MangaDexSource implements MangaSource {
  info: SourceInfo;
  private originalLanguages?: string[];
  private groupId?: string;

  constructor(options?: {
    id?: string;
    name?: string;
    description?: string;
    originalLanguages?: string[];
    groupId?: string;
    icon?: string;
  }) {
    this.originalLanguages = options?.originalLanguages;
    this.groupId = options?.groupId;
    this.info = {
      id: options?.id ?? "mangadex",
      name: options?.name ?? "MangaDex",
      lang: "Multi",
      icon: options?.icon ?? "MD",
      description:
        options?.description ??
        "Official MangaDex v5 API — high-quality scanlations across Manga, Manhwa, and Manhua.",
      supportsLatest: true,
      baseUrl: "https://mangadex.org",
    };
  }

  async browse(params: BrowseParams): Promise<BrowseResult> {
    const page = Math.max(1, params.page ?? 1);
    const limit = 24;
    const offset = (page - 1) * limit;

    if (this.groupId && params.mode !== "search") {
      const chUrl = new URL(`${MANGADEX_API}/chapter`);
      chUrl.searchParams.set("limit", "60");
      chUrl.searchParams.set("offset", String((page - 1) * 60));
      chUrl.searchParams.append("groups[]", this.groupId);
      chUrl.searchParams.set("order[readableAt]", "desc");
      chUrl.searchParams.append("contentRating[]", "safe");
      chUrl.searchParams.append("contentRating[]", "suggestive");
      chUrl.searchParams.append("translatedLanguage[]", "en");

      const chRes = await fetch(chUrl.toString(), {
        headers: HEADERS,
        next: { revalidate: 120 },
      });
      if (!chRes.ok) {
        throw new Error(`MangaDex group feed failed (${chRes.status})`);
      }
      const chData = (await chRes.json()) as {
        data: MangaDexChapter[];
        total: number;
      };
      const mangaIds = Array.from(
        new Set(
          (chData.data ?? [])
            .map((c) => c.relationships.find((r) => r.type === "manga")?.id)
            .filter((id): id is string => Boolean(id))
        )
      ).slice(0, 24);

      if (mangaIds.length === 0) {
        return { items: [], hasNextPage: false, page };
      }

      const mUrl = new URL(`${MANGADEX_API}/manga`);
      mUrl.searchParams.set("limit", "24");
      mUrl.searchParams.append("includes[]", "cover_art");
      mUrl.searchParams.append("includes[]", "author");
      for (const id of mangaIds) {
        mUrl.searchParams.append("ids[]", id);
      }

      const mRes = await fetch(mUrl.toString(), {
        headers: HEADERS,
        next: { revalidate: 120 },
      });
      if (!mRes.ok) {
        throw new Error(`MangaDex group manga failed (${mRes.status})`);
      }
      const mData = (await mRes.json()) as { data: MangaDexManga[] };
      return {
        items: (mData.data ?? []).map((m) => mapMangaItem(m, this.info.id)),
        hasNextPage: page * 60 < (chData.total ?? 0),
        page,
      };
    }

    const url = new URL(`${MANGADEX_API}/manga`);
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("offset", String(offset));
    url.searchParams.append("includes[]", "cover_art");
    url.searchParams.append("includes[]", "author");
    url.searchParams.append("contentRating[]", "safe");
    url.searchParams.append("contentRating[]", "suggestive");
    url.searchParams.set("hasAvailableChapters", "true");
    url.searchParams.append("availableTranslatedLanguage[]", "en");

    if (this.originalLanguages?.length) {
      for (const lang of this.originalLanguages) {
        url.searchParams.append("originalLanguage[]", lang);
      }
    }

    if (params.mode === "search" && params.query?.trim()) {
      url.searchParams.set("title", params.query.trim());
      url.searchParams.set("order[relevance]", "desc");
    } else if (params.mode === "latest") {
      url.searchParams.set("order[latestUploadedChapter]", "desc");
    } else {
      url.searchParams.set("order[followedCount]", "desc");
    }

    const res = await fetch(url.toString(), {
      headers: HEADERS,
      next: { revalidate: 120 },
    });

    if (!res.ok) {
      throw new Error(`MangaDex browse failed (${res.status})`);
    }

    const data = (await res.json()) as {
      data: MangaDexManga[];
      total: number;
    };

    return {
      items: (data.data ?? []).map((m) => mapMangaItem(m, this.info.id)),
      hasNextPage: offset + limit < (data.total ?? 0),
      page,
    };
  }

  async getMangaDetails(mangaId: string, lang = "en"): Promise<MangaDetails> {
    const detailUrl = new URL(`${MANGADEX_API}/manga/${mangaId}`);
    detailUrl.searchParams.append("includes[]", "cover_art");
    detailUrl.searchParams.append("includes[]", "author");
    detailUrl.searchParams.append("includes[]", "artist");

    const feedUrl = new URL(`${MANGADEX_API}/manga/${mangaId}/feed`);
    feedUrl.searchParams.set("limit", "500");
    feedUrl.searchParams.set("order[chapter]", "desc");
    feedUrl.searchParams.set("order[volume]", "desc");
    feedUrl.searchParams.append("includes[]", "scanlation_group");
    feedUrl.searchParams.append("contentRating[]", "safe");
    feedUrl.searchParams.append("contentRating[]", "suggestive");
    feedUrl.searchParams.append("contentRating[]", "erotica");
    if (lang && lang !== "all") {
      feedUrl.searchParams.append("translatedLanguage[]", lang);
    }

    const [detailRes, feedRes] = await Promise.all([
      fetch(detailUrl.toString(), { headers: HEADERS, next: { revalidate: 300 } }),
      fetch(feedUrl.toString(), { headers: HEADERS, next: { revalidate: 120 } }),
    ]);

    if (!detailRes.ok) {
      throw new Error(`MangaDex details failed (${detailRes.status})`);
    }

    const detailJson = (await detailRes.json()) as { data: MangaDexManga };
    const manga = detailJson.data;
    const baseItem = mapMangaItem(manga, this.info.id);

    let chapters: Chapter[] = [];
    if (feedRes.ok) {
      const feedJson = (await feedRes.json()) as { data: MangaDexChapter[] };
      chapters = (feedJson.data ?? [])
        .filter((ch) => !ch.attributes.externalUrl && (ch.attributes.pages ?? 0) > 0)
        .map((ch) => {
          const group = ch.relationships.find(
            (r) => r.type === "scanlation_group"
          );
          const chNum = ch.attributes.chapter
            ? parseFloat(ch.attributes.chapter)
            : null;
          const chLabel = ch.attributes.chapter
            ? `Ch. ${ch.attributes.chapter}`
            : "Oneshot";
          const title = ch.attributes.title
            ? `${chLabel} - ${ch.attributes.title}`
            : chLabel;

          return {
            id: ch.id,
            mangaId,
            sourceId: this.info.id,
            title,
            chapterNumber: Number.isNaN(chNum) ? null : chNum,
            volume: ch.attributes.volume ?? null,
            lang: ch.attributes.translatedLanguage,
            scanlator: (group?.attributes?.name as string | undefined) ?? "No Group",
            publishedAt: ch.attributes.readableAt ?? ch.attributes.publishAt,
            pagesCount: ch.attributes.pages,
          };
        });
    }

    const altTitles =
      manga.attributes.altTitles
        ?.map((t) => Object.values(t)[0])
        .filter(Boolean) ?? [];

    return {
      ...baseItem,
      altTitles: Array.from(new Set(altTitles)).slice(0, 5),
      description: pickLocalizedText(
        manga.attributes.description,
        "No synopsis available."
      ),
      artist: extractArtist(manga),
      year: manga.attributes.year ?? null,
      contentRating: manga.attributes.contentRating,
      chapters,
    };
  }

  async getChapterPages(chapterId: string): Promise<PageItem[]> {
    const res = await fetch(`${MANGADEX_API}/at-home/server/${chapterId}`, {
      headers: HEADERS,
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`MangaDex at-home failed (${res.status})`);
    }

    const data = (await res.json()) as {
      baseUrl: string;
      chapter: {
        hash: string;
        data: string[];
        dataSaver: string[];
      };
    };

    const files = data.chapter.data?.length
      ? data.chapter.data
      : data.chapter.dataSaver;
    const quality = data.chapter.data?.length ? "data" : "data-saver";

    return files.map((file, index) => ({
      index,
      url: proxyImageUrl(
        `${data.baseUrl}/${quality}/${data.chapter.hash}/${file}`
      ),
    }));
  }
}