import AsyncStorage from "@react-native-async-storage/async-storage";
import { requestCache } from "./requests";
import type {
  BrowseResult,
  FormatFilter,
  MangaDetails,
  MangaItem,
  PageItem,
  SourceVariant,
} from "../types";
import { applyCachedAniList, fetchAniListById, fetchAniListInfo } from "./anilist";
import { browseAsura, getAsuraChapterUrl, getAsuraDetails, getAsuraPages, parseAsuraDetailsHtml, parseAsuraPagesHtml } from "./asurascans";
import {
  browseMangaDex,
  getMangaDexDetails,
  getMangaDexPages,
} from "./mangadex";
import {
  browseThunderScans,
  getThunderChapterUrl,
  getThunderDetails,
  getThunderPages,
  parseThunderDetailsHtml,
  parseThunderPagesHtml,
} from "./thunderscans";
import {
  browseWeebCentral,
  getWeebCentralChapterUrl,
  getWeebCentralDetails,
  getWeebCentralPages,
  parseWeebCentralDetailsHtml,
  parseWeebCentralPagesHtml,
} from "./weebcentral";
import {
  browseWebtoons,
  getWebtoonsDetails,
  getWebtoonsPages,
} from "./webtoons";

const ACTIVE_GROUPS = [
  { id: "group-reset", groupId: "ea1459cf-278e-4b43-8322-09a82ab9f358" },
  { id: "group-rizz", groupId: "caa7cb3e-8a64-4b76-96ba-c632cac8b69f" },
  { id: "group-flame", groupId: "f91b5324-9151-466d-9758-1081aeee8c4d" },
  { id: "group-drake", groupId: "50caf96d-fe2b-4638-9d13-4954b782e112" },
  { id: "group-vortex", groupId: "13e87775-f8b2-4d5f-a814-8dc245820e5a" },
  { id: "group-temple", groupId: "5cfa33f2-c6ea-4928-bf38-9279363bf580" },
  { id: "group-realm", groupId: "eb888eff-7e36-4f24-bd5d-db0b1c774443" },
  { id: "group-kdt", groupId: "151f8626-0ccd-4625-86f0-4421017ce04d" },
  { id: "group-stonescape", groupId: "2c6c02a1-1983-4444-84a8-c3da32661c39" },
  { id: "group-manhuaplus", groupId: "74546d4d-9b9e-4603-8677-a01ba3d13a23" },
  { id: "group-rokari", groupId: "c74cebee-e614-4e59-beab-1d6bec659bf1" },
  { id: "group-bbl", groupId: "93580c62-0eb2-43e1-96ba-2b6edcc7b067" },
  { id: "group-speedcat", groupId: "94f93c23-514e-4774-8984-ce37c8220789" },
  { id: "group-rehashed", groupId: "7b732453-78c6-43c4-9e07-75a201f97a8a" },
  { id: "group-reaper", groupId: "60cd2475-b73b-4347-ba3f-a91b913a965e" },
  { id: "group-tcb", groupId: "db85f2a1-d69b-4181-a7a0-aa37db4bcbcf" },
  { id: "group-lht", groupId: "24adf288-d0e3-4d34-b342-bf8c189aacaa" },
  { id: "group-anonymous", groupId: "f19ee895-ecd8-4061-a655-3d8f5c3aa7df" },
];

export const ACTIVE_SOURCES_LIST: Array<{ id: string; name: string; kind: "Direct" | "Scanlation" }> = [
  { id: "weebcentral", name: "WeebCentral", kind: "Direct" },
  { id: "webtoons", name: "Webtoons", kind: "Direct" },
  { id: "asurascans", name: "Asura Scans", kind: "Direct" },
  { id: "thunderscans", name: "Thunderscans", kind: "Direct" },
  { id: "mangadex-manhwa", name: "MangaDex (Manhwa)", kind: "Direct" },
  { id: "mangadex-manga", name: "MangaDex (Manga)", kind: "Direct" },
  { id: "mangadex-manhua", name: "MangaDex (Manhua)", kind: "Direct" },
  { id: "mangadex", name: "MangaDex (All)", kind: "Direct" },
  { id: "group-reset", name: "Reset Scans", kind: "Scanlation" },
  { id: "group-rizz", name: "Rizz Fables", kind: "Scanlation" },
  { id: "group-flame", name: "Flame Comics", kind: "Scanlation" },
  { id: "group-drake", name: "Drake Scans", kind: "Scanlation" },
  { id: "group-vortex", name: "Vortex Scans", kind: "Scanlation" },
  { id: "group-temple", name: "Temple Scan", kind: "Scanlation" },
  { id: "group-realm", name: "Realm Scans", kind: "Scanlation" },
  { id: "group-kdt", name: "KDT Scans", kind: "Scanlation" },
  { id: "group-stonescape", name: "StoneScape", kind: "Scanlation" },
  { id: "group-manhuaplus", name: "Manhua Plus", kind: "Scanlation" },
  { id: "group-rokari", name: "Rokari Comics", kind: "Scanlation" },
  { id: "group-bbl", name: "BBL Scans", kind: "Scanlation" },
  { id: "group-speedcat", name: "Speedcat", kind: "Scanlation" },
  { id: "group-rehashed", name: "Rehashed Scans", kind: "Scanlation" },
  { id: "group-reaper", name: "Reaper Scans", kind: "Scanlation" },
  { id: "group-tcb", name: "TCB Scans", kind: "Scanlation" },
  { id: "group-lht", name: "LHTranslation", kind: "Scanlation" },
  { id: "group-anonymous", name: "/a/nonymous", kind: "Scanlation" },
];

const popularKey = "kuro.mobile.popular.v1";
const browseCache = requestCache<BrowseResult>(24, 120000, r => r.items.length > 0);
const primaryCache = requestCache<MangaDetails>(40, 180000, d => d.chapters.length > 0);
const variantCache = requestCache<MangaDetails>(12, 180000, d => d.chapters.length > 0);
const pageCache = requestCache<PageItem[]>(8, 60000, pages => pages.length > 0);

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, "")
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]+/g, " ")
    .trim();
}

export type StatusFilter = "all" | "ongoing" | "completed" | "hiatus" | "cancelled";

type BrowseParams = {
  mode: "popular" | "latest" | "search";
  format: FormatFilter;
  status?: StatusFilter;
  sourceId?: string;
  query?: string;
  page: number;
};

type Preview = (items: MangaItem[]) => void;
const previews = new Map<string, { items: MangaItem[]; listeners: Set<Preview> }>();

export function browseUnified(params: BrowseParams, onPreview?: Preview, refresh = false) {
  const { mode, format, status = "all", sourceId = "all", query, page } = params;
  const cacheKey = `${mode}:${format}:${status}:${sourceId}:${page}:${query?.trim().toLowerCase() ?? ""}`;
  let preview = previews.get(cacheKey);
  if (!preview) {
    preview = { items: [], listeners: new Set<Preview>() };
    previews.set(cacheKey, preview);
  }
  const shared = preview;
  if (onPreview) {
    shared.listeners.add(onPreview);
    if (shared.items.length) onPreview(shared.items);
  }
  const popular = mode === "popular" && page === 1 && format === "all" &&
    status === "all" && sourceId === "all" && !query;
  return browseCache(cacheKey, async () => {
    // Only the default public feed is retained across app restarts.
    if (popular && !refresh) {
      try {
        const raw = await AsyncStorage.getItem(popularKey);
        if (raw) {
          const saved = JSON.parse(raw) as { expires: number; result: BrowseResult };
          if (saved.expires > Date.now() && saved.result.items.length) return saved.result;
        }
      } catch { /* A miss or damaged snapshot should never block the catalog. */ }
    }
    const result = await loadBrowse(params, items => {
      shared.items = items;
      shared.listeners.forEach(listener => listener(items));
    });
    if (popular && result.items.length) {
      const snapshot = JSON.stringify({ expires: Date.now() + 120000, result });
      void AsyncStorage.setItem(popularKey, snapshot).catch(() => {});
    }
    return result;
  }, refresh).then(result => ({ ...result, items: applyCachedAniList(result.items) })).finally(() => {
    if (previews.get(cacheKey) === shared) previews.delete(cacheKey);
  });
}

async function loadBrowse(params: BrowseParams, onPreview: Preview) {
  const { mode, format, status = "all", sourceId = "all", query, page } = params;
  const mdStatus = status !== "all" ? status : undefined;
  const tasks: Array<Promise<BrowseResult>> = [];

  if (sourceId && sourceId !== "all") {
    const grp = ACTIVE_GROUPS.find((g) => g.id === sourceId);
    if (grp) {
      tasks.push(
        browseMangaDex({
          sourceId: grp.id,
          mode: mode === "popular" ? "latest" : mode,
          query,
          page,
          groupId: grp.groupId,
          status: mdStatus,
        })
      );
    } else if (sourceId === "weebcentral") {
      tasks.push(browseWeebCentral({ mode, query, page }));
    } else if (sourceId === "asurascans") {
      tasks.push(browseAsura({ mode, query, page }));
    } else if (sourceId === "thunderscans") {
      tasks.push(browseThunderScans({ mode, query, page }));
    } else if (sourceId === "webtoons") {
      tasks.push(browseWebtoons({ mode, query, page }));
    } else if (sourceId === "mangadex-manhwa") {
      tasks.push(browseMangaDex({ sourceId, mode, query, page, originalLanguages: ["ko"], status: mdStatus }));
    } else if (sourceId === "mangadex-manga") {
      tasks.push(browseMangaDex({ sourceId, mode, query, page, originalLanguages: ["ja"], status: mdStatus }));
    } else if (sourceId === "mangadex-manhua") {
      tasks.push(browseMangaDex({ sourceId, mode, query, page, originalLanguages: ["zh", "zh-hk"], status: mdStatus }));
    } else {
      tasks.push(browseMangaDex({ sourceId: "mangadex", mode, query, page, status: mdStatus }));
    }
  } else {
  if (format === "all" || format === "manhwa") {
    tasks.push(browseWebtoons({ mode, query, page }));
    tasks.push(browseAsura({ mode, query, page }));
    tasks.push(browseThunderScans({ mode, query, page }));
    tasks.push(
      browseMangaDex({
        sourceId: "mangadex-manhwa",
        mode,
        query,
        page,
        originalLanguages: ["ko"],
        status: mdStatus,
      })
    );
  }

  if (format === "all" || format === "manga") {
    tasks.push(browseWeebCentral({ mode, query, page }));
    tasks.push(
      browseMangaDex({
        sourceId: "mangadex-manga",
        mode,
        query,
        page,
        originalLanguages: ["ja"],
        status: mdStatus,
      })
    );
  }

  if (format === "all" || format === "manhua") {
    tasks.push(
      browseMangaDex({
        sourceId: "mangadex-manhua",
        mode,
        query,
        page,
        originalLanguages: ["zh", "zh-hk"],
        status: mdStatus,
      })
    );
  }

  if (format === "all") {
    tasks.push(
      browseMangaDex({ sourceId: "mangadex", mode, query, page, status: mdStatus })
    );
  }

  if (mode === "latest") {
    const start = ((page - 1) * 4) % ACTIVE_GROUPS.length;
    const slice = [
      ...ACTIVE_GROUPS.slice(start, start + 4),
      ...ACTIVE_GROUPS.slice(0, Math.max(0, 4 - (ACTIVE_GROUPS.length - start))),
    ];
    for (const g of slice) {
      tasks.push(
        browseMangaDex({
          sourceId: g.id,
          mode,
          query,
          page,
          groupId: g.groupId,
          status: mdStatus,
        })
      );
    }
  }

  }

  const seen = new Set<string>();
  const items: MangaItem[] = [];
  const buckets: MangaItem[][] = [];
  let hasNextPage = false;
  let completed = 0;
  const append = (item: MangaItem) => {
    const key = normalizeTitle(item.title) || item.sourceId + ":" + item.id;
    if (seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };
  // Keep the visible rows stable as slower providers finish. Other callers
  // (e.g. exact title matching) still receive the complete search result.
  await Promise.allSettled(tasks.map(async task => {
    const result = await task;
    completed++;
    if (result.hasNextPage) hasNextPage = true;
    const filtered = result.items.filter(item => {
      if (sourceId === "all" && format === "manhwa" && !item.isWebtoon) return false;
      if (sourceId === "all" && format === "manga" && item.isWebtoon) return false;
      return status === "all" || item.status === status;
    });
    if (!filtered.length) return;
    buckets.push(filtered);
    filtered.slice(0, 9).forEach(append);
    onPreview(applyCachedAniList(items));
  }));
  if (!completed) throw new Error("No sources responded. Try again.");

  let idx = 0;
  let added = true;
  while (added) {
    added = false;
    for (const bucket of buckets) {
      if (idx < bucket.length) {
        added = true;
        append(bucket[idx]);
      }
    }
    idx++;
  }

  return { items, hasNextPage, page };
}

type DetailOptions = { refresh?: boolean; alternatives?: boolean; chapterId?: string };

export function getMangaDetails(
  sourceId: string,
  mangaId: string,
  fallbackTitle?: string,
  options: DetailOptions = {}
): Promise<MangaDetails> {
  const key = sourceId + ":" + mangaId;
  return primaryCache(key, () => loadPrimary(sourceId, mangaId, fallbackTitle), options.refresh)
    .then(data => {
      const needsMatch = options.chapterId && !data.chapters.some(ch => ch.id === options.chapterId);
      if (data.chapters.length && !options.alternatives && !needsMatch) return data;
      return variantCache(key, () => findAlternatives(data), options.refresh);
    }, error => {
      if (!fallbackTitle) throw error;
      return variantCache(key, () => findAlternatives({
        id: mangaId, sourceId, title: fallbackTitle, coverUrl: "",
        description: "Primary source unavailable. Showing alternative sources.",
        chapters: [],
      }, error), options.refresh);
    });
}

const sourceLabel = (id: string) => {
  if (id === "asurascans") return "Asura Scans";
  if (id === "thunderscans") return "Thunderscans";
  if (id === "weebcentral") return "WeebCentral";
  if (id === "webtoons") return "Webtoons";
  if (id.startsWith("mangadex")) return "MangaDex";
  return id;
};

async function loadPrimary(sourceId: string, mangaId: string, fallbackTitle?: string) {
  let data: MangaDetails;
  if (sourceId === "anilist") {
    const ani = await fetchAniListById(Number(mangaId));
    data = {
      id: mangaId,
      sourceId: "anilist",
      title: ani?.title || fallbackTitle || "AniList Series",
      coverUrl: ani?.coverUrl || "",
      description: "Imported from AniList.",
      webUrl: ani?.siteUrl,
      chapters: [],
    };
  } else if (sourceId === "weebcentral") data = await getWeebCentralDetails(mangaId);
  else if (sourceId === "webtoons") data = await getWebtoonsDetails(mangaId);
  else if (sourceId === "asurascans") data = await getAsuraDetails(mangaId);
  else if (sourceId === "thunderscans") data = await getThunderDetails(mangaId);
  else data = await getMangaDexDetails(mangaId, sourceId);

  const variants: SourceVariant[] = [];
  if (data.chapters.length > 0) {
    variants.push({
      sourceId: data.sourceId,
      sourceName: sourceLabel(data.sourceId),
      mangaId: data.id,
      chapters: data.chapters,
    });
  }

  return { ...data, sources: variants };
}

async function findAlternatives(data: MangaDetails, primaryErr?: unknown) {
  const { sourceId } = data;
  const variants = [...(data.sources ?? [])];
  try {
    const ani = await fetchAniListInfo(data.title);
    const searchTitles = Array.from(
      new Set(
        [ani?.title, ani?.romajiTitle, data.title, ...(ani?.altTitles ?? [])]
          .filter((t): t is string => Boolean(t && t.trim().length > 1))
      )
    ).slice(0, 4);

    const normTargets = new Set(searchTitles.map((t) => normalizeTitle(t)));
    const isMdPrimary = sourceId.startsWith("mangadex");

    const searchAndPick = async (
      fn: (q: string) => Promise<BrowseResult>
    ): Promise<MangaItem | null> => {
      for (const q of searchTitles.slice(0, 3)) {
        try {
          const res = await fn(q);
          const match = res.items.find((it) => {
            const n = normalizeTitle(it.title);
            return (
              normTargets.has(n) ||
              Array.from(normTargets).some(
                (t) => n.length > 3 && t.length > 3 && (n.includes(t) || t.includes(n))
              )
            );
          });
          if (match) return match;
        } catch {
          // try next title
        }
      }
      return null;
    };

    const matches = [
      sourceId !== "asurascans"
        ? searchAndPick((q) => browseAsura({ mode: "search", query: q, page: 1 }))
        : Promise.resolve(null),
      sourceId !== "thunderscans"
        ? searchAndPick((q) => browseThunderScans({ mode: "search", query: q, page: 1 }))
        : Promise.resolve(null),
      sourceId !== "weebcentral"
        ? searchAndPick((q) => browseWeebCentral({ mode: "search", query: q, page: 1 }))
        : Promise.resolve(null),
      sourceId !== "webtoons"
        ? searchAndPick((q) => browseWebtoons({ mode: "search", query: q, page: 1 }))
        : Promise.resolve(null),
      !isMdPrimary
        ? searchAndPick((q) => browseMangaDex({ sourceId: "mangadex", mode: "search", query: q, page: 1 }))
        : Promise.resolve(null),
    ];

    await Promise.all(
      matches.map(async candidate => {
        const match = await candidate;
        if (!match) return;
        try {
          const altDetails = await primaryCache(match.sourceId + ":" + match.id,
            () => loadPrimary(match.sourceId, match.id));
          if (altDetails && altDetails.chapters.length > 0) {
            variants.push({
              sourceId: match.sourceId,
              sourceName: sourceLabel(match.sourceId),
              mangaId: match.id,
              chapters: altDetails.chapters,
            });
            if ((!data.description || data.description === "Imported from AniList.") && altDetails.description) {
              data = { ...data, description: altDetails.description };
            }
          }
        } catch {
          // ignore source failure
        }
      })
    );
  } catch {
    // Ignore multi-source error
  }

  variants.sort((a, b) => b.chapters.length - a.chapters.length);
  if (variants.length > 0) {
    data = {
      ...data,
      chapters: variants[0].chapters,
      sources: variants,
    };
  } else if (primaryErr) {
    throw primaryErr;
  }

  return data;
}

export function getChapterPages(sourceId: string, chapterId: string, refresh = false) {
  return pageCache(sourceId + ":" + chapterId, () => loadChapterPages(sourceId, chapterId), refresh);
}

async function loadChapterPages(
  sourceId: string,
  chapterId: string
): Promise<PageItem[]> {
  if (sourceId === "weebcentral") return getWeebCentralPages(chapterId);
  if (sourceId === "webtoons") return getWebtoonsPages(chapterId);
  if (sourceId === "asurascans") return getAsuraPages(chapterId);
  if (sourceId === "thunderscans") return getThunderPages(chapterId);
  return getMangaDexPages(chapterId);
}
export function isCloudflareSource(sourceId: string): boolean {
  return sourceId === "asurascans" || sourceId === "thunderscans" || sourceId === "weebcentral";
}

// History only stores the source and series ID, even for entries outside the shelf.
export function getSeriesWebUrl(sourceId: string, mangaId: string): string | undefined {
  const id = encodeURIComponent(mangaId);
  if (sourceId === "asurascans") return `https://asurascans.com/comics/${id}`;
  if (sourceId === "thunderscans") return `https://en-thunderscans.com/comics/${id}/`;
  if (sourceId === "weebcentral") return `https://weebcentral.com/series/${id}`;
  return undefined;
}

export function getChapterWebUrl(sourceId: string, chapterId: string): string | null {
  if (sourceId === "asurascans") return getAsuraChapterUrl(chapterId);
  if (sourceId === "thunderscans") return getThunderChapterUrl(chapterId);
  if (sourceId === "weebcentral") return getWeebCentralChapterUrl(chapterId);
  return null;
}

export function parseSourceDetailsHtml(
  sourceId: string,
  id: string,
  html: string
): MangaDetails | null {
  if (sourceId === "asurascans") return parseAsuraDetailsHtml(id, html);
  if (sourceId === "thunderscans") return parseThunderDetailsHtml(id, html);
  if (sourceId === "weebcentral") return parseWeebCentralDetailsHtml(id, html);
  return null;
}

export function parseSourcePagesHtml(sourceId: string, html: string): PageItem[] {
  if (sourceId === "asurascans") return parseAsuraPagesHtml(html);
  if (sourceId === "thunderscans") return parseThunderPagesHtml(html);
  if (sourceId === "weebcentral") return parseWeebCentralPagesHtml(html);
  return [];
}
