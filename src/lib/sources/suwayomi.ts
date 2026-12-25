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

export function getSuwayomiHeaders(): Record<string, string> {
  const user = process.env.SUWAYOMI_USER;
  const pass = process.env.SUWAYOMI_PASS;
  if (!user || !pass) return {};
  const token = Buffer.from(`${user}:${pass}`).toString("base64");
  return { Authorization: `Basic ${token}` };
}
export function getSuwayomiBaseUrl(): string {
  return (process.env.SUWAYOMI_URL || "http://127.0.0.1:4567").replace(
    /\/+$/,
    ""
  );
}

interface SuwayomiSourceItem {
  id: string;
  name: string;
  lang: string;
  supportsLatest?: boolean;
}

interface SuwayomiManga {
  id: number;
  title: string;
  thumbnailUrl?: string;
  author?: string | null;
  artist?: string | null;
  description?: string | null;
  genre?: string[];
  status?: string;
}

interface SuwayomiChapter {
  id: number;
  name: string;
  chapterNumber: number;
  scanlator?: string | null;
  uploadDate?: number;
  pageCount?: number;
  index: number;
}

function mapSuwayomiManga(m: SuwayomiManga, baseUrl: string): MangaItem {
  const thumb = m.thumbnailUrl
    ? m.thumbnailUrl.startsWith("http")
      ? m.thumbnailUrl
      : `${baseUrl}${m.thumbnailUrl}`
    : "";
  const tags = m.genre ?? [];
  return {
    id: String(m.id),
    sourceId: "suwayomi",
    title: m.title || "Untitled",
    coverUrl: thumb ? proxyImageUrl(thumb) : "",
    author: m.author ?? undefined,
    status: normalizeStatus(m.status),
    tags: tags.slice(0, 6),
    isWebtoon: tags.some((t) =>
      ["webtoon", "manhwa", "long strip"].includes(t.toLowerCase())
    ),
  };
}

export class SuwayomiSource implements MangaSource {
  info: SourceInfo = {
    id: "suwayomi",
    name: "Suwayomi Local Bridge",
    lang: "Multi",
    icon: "SW",
    description:
      "Connects automatically to a local Suwayomi-Server (port 4567) for Tachiyomi/Mihon extensions.",
    supportsLatest: true,
    baseUrl: getSuwayomiBaseUrl(),
  };

  async browse(params: BrowseParams): Promise<BrowseResult> {
    const baseUrl = getSuwayomiBaseUrl();
    const page = Math.max(1, params.page ?? 1);

    let sources: SuwayomiSourceItem[] = [];
    try {
      const res = await fetch(`${baseUrl}/api/v1/source/list`, {
        headers: getSuwayomiHeaders(),
        signal: AbortSignal.timeout(1500),
        cache: "no-store",
      });
      if (!res.ok) return { items: [], hasNextPage: false, page };
      sources = (await res.json()) as SuwayomiSourceItem[];
    } catch {
      // Suwayomi-Server is not running locally; fail silently
      return { items: [], hasNextPage: false, page };
    }

    const enSources = sources.filter(
      (s) => s.lang === "en"
    );
    const activeSources =
      params.mode === "search"
        ? enSources.slice(0, 18)
        : (() => {
            const batchSize = 8;
            if (enSources.length <= batchSize) return enSources;
            const start = ((page - 1) * batchSize) % enSources.length;
            return [
              ...enSources.slice(start, start + batchSize),
              ...enSources.slice(
                0,
                Math.max(0, batchSize - (enSources.length - start))
              ),
            ];
          })();

    if (activeSources.length === 0) {
      return { items: [], hasNextPage: false, page };
    }

    const results = await Promise.all(
      activeSources.map(async (src) => {
        try {
          let endpoint = `${baseUrl}/api/v1/source/${src.id}/popular/${page}`;
          if (params.mode === "search" && params.query?.trim()) {
            endpoint = `${baseUrl}/api/v1/source/${src.id}/search?searchTerm=${encodeURIComponent(
              params.query.trim()
            )}&pageNum=${page}`;
          } else if (params.mode === "latest" && src.supportsLatest) {
            endpoint = `${baseUrl}/api/v1/source/${src.id}/latest/${page}`;
          }

          const r = await fetch(endpoint, {
            headers: getSuwayomiHeaders(),
            signal: AbortSignal.timeout(5000),
            cache: "no-store",
          });
          if (!r.ok) return { mangaList: [] as SuwayomiManga[], hasNextPage: false };
          return (await r.json()) as {
            mangaList: SuwayomiManga[];
            hasNextPage: boolean;
          };
        } catch {
          return { mangaList: [] as SuwayomiManga[], hasNextPage: false };
        }
      })
    );

    const items: MangaItem[] = [];
    let hasNextPage = false;
    for (const res of results) {
      if (res.hasNextPage) hasNextPage = true;
      for (const m of res.mangaList ?? []) {
        items.push(mapSuwayomiManga(m, baseUrl));
      }
    }

    return { items, hasNextPage, page };
  }

  async getMangaDetails(mangaId: string): Promise<MangaDetails> {
    const baseUrl = getSuwayomiBaseUrl();
    const [mRes, cRes] = await Promise.all([
      fetch(`${baseUrl}/api/v1/manga/${encodeURIComponent(mangaId)}/full`, {
        cache: "no-store",
      }),
      fetch(
        `${baseUrl}/api/v1/manga/${encodeURIComponent(
          mangaId
        )}/chapters?onlineFetch=true`,
        { cache: "no-store" }
      ),
    ]);

    if (!mRes.ok) {
      throw new Error(`Suwayomi manga fetch failed (${mRes.status})`);
    }
    const manga = (await mRes.json()) as SuwayomiManga;
    const baseItem = mapSuwayomiManga(manga, baseUrl);

    const rawChapters = cRes.ok
      ? ((await cRes.json()) as SuwayomiChapter[])
      : [];

    const chapters: Chapter[] = rawChapters.map((ch) => ({
      id: `${mangaId}:${ch.index}`,
      mangaId: String(manga.id),
      sourceId: "suwayomi",
      title: ch.name || `Ch. ${ch.chapterNumber}`,
      chapterNumber: ch.chapterNumber >= 0 ? ch.chapterNumber : null,
      lang: "en",
      scanlator: ch.scanlator ?? undefined,
      publishedAt: ch.uploadDate
        ? new Date(ch.uploadDate).toISOString()
        : undefined,
      pagesCount: ch.pageCount,
    }));

    return {
      ...baseItem,
      description: manga.description || "No synopsis available.",
      artist: manga.artist ?? undefined,
      chapters,
    };
  }

  async getChapterPages(chapterId: string): Promise<PageItem[]> {
    const baseUrl = getSuwayomiBaseUrl();
    const [mangaId, chapterIndex] = chapterId.split(":");
    if (!mangaId || !chapterIndex) {
      throw new Error("Invalid Suwayomi chapter ID");
    }

    const res = await fetch(
      `${baseUrl}/api/v1/manga/${encodeURIComponent(
        mangaId
      )}/chapter/${encodeURIComponent(chapterIndex)}`,
      { cache: "no-store" }
    );
    if (!res.ok) {
      throw new Error(`Suwayomi chapter fetch failed (${res.status})`);
    }
    const ch = (await res.json()) as { pageCount?: number };
    const count = ch.pageCount ?? 0;

    return Array.from({ length: count }, (_, idx) => ({
      index: idx,
      url: proxyImageUrl(
        `${baseUrl}/api/v1/manga/${encodeURIComponent(
          mangaId
        )}/chapter/${encodeURIComponent(chapterIndex)}/page/${idx}`
      ),
    }));
  }
}