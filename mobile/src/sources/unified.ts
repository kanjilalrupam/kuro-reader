import type {
  BrowseResult,
  FormatFilter,
  MangaDetails,
  MangaItem,
  PageItem,
  SourceVariant,
} from "../types";
import { enrichWithAniList, fetchAniListById, fetchAniListInfo } from "./anilist";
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

const browseCache = new Map<string, { at: number; data: BrowseResult }>();
const browseInFlight = new Map<string, Promise<BrowseResult>>();
const detailsCache = new Map<string, { at: number; data: MangaDetails }>();
const BROWSE_TTL_MS = 2 * 60 * 1000;
const DETAILS_TTL_MS = 3 * 60 * 1000;
function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, "")
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]+/g, " ")
    .trim();
}

export type StatusFilter = "all" | "ongoing" | "completed" | "hiatus" | "cancelled";

export async function browseUnified(params: {
  mode: "popular" | "latest" | "search";
  format: FormatFilter;
  status?: StatusFilter;
  sourceId?: string;
  query?: string;
  page: number;
}): Promise<BrowseResult> {
  const { mode, format, status = "all", sourceId = "all", query, page } = params;
  const mdStatus = status !== "all" ? status : undefined;
  const cacheKey = `${mode}:${format}:${status}:${sourceId}:${page}:${query?.trim().toLowerCase() ?? ""}`;
  const cached = browseCache.get(cacheKey);
  if (cached && Date.now() - cached.at < BROWSE_TTL_MS) {
    return cached.data;
  }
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

  const settled = await Promise.allSettled(tasks);
  const seen = new Set<string>();
  const items: MangaItem[] = [];
  let hasNextPage = false;

  const buckets: MangaItem[][] = [];
  for (const res of settled) {
    if (res.status !== "fulfilled") continue;
    if (res.value.hasNextPage) hasNextPage = true;
    const filtered = res.value.items.filter((item) => {
      if (sourceId === "all") {
        if (format === "manhwa" && !item.isWebtoon) return false;
        if (format === "manga" && item.isWebtoon) return false;
      }
      if (status !== "all" && item.status !== status) return false;
      return true;
    });
    if (filtered.length > 0) buckets.push(filtered);
  }

  let idx = 0;
  let added = true;
  while (added) {
    added = false;
    for (const bucket of buckets) {
      if (idx < bucket.length) {
        added = true;
        const item = bucket[idx];
        const key = normalizeTitle(item.title) || `${item.sourceId}:${item.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          items.push(item);
        }
      }
    }
    idx++;
  }

  const enrichedItems = await enrichWithAniList(items, 48);
  const result = { items: enrichedItems, hasNextPage, page };
  if (items.length > 0) {
    browseCache.set(cacheKey, { at: Date.now(), data: result });
  }
  return result;
}

export async function getMangaDetails(
  sourceId: string,
  mangaId: string,
  fallbackTitle?: string
): Promise<MangaDetails> {
  const key = `${sourceId}:${mangaId}`;
  const cached = detailsCache.get(key);
  if (cached && Date.now() - cached.at < DETAILS_TTL_MS) {
    return cached.data;
  }
  let primaryErr: unknown = null;
  let data: MangaDetails;
  try {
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
  } catch (err) {
    primaryErr = err;
    if (!fallbackTitle) throw err;
    data = {
      id: mangaId,
      sourceId,
      title: fallbackTitle,
      coverUrl: "",
      description: "Primary source unavailable; loaded from alternative sources.",
      chapters: [],
    };
  }

  const sourceLabel = (id: string) => {
    if (id === "asurascans") return "Asura Scans";
    if (id === "thunderscans") return "Thunderscans";
    if (id === "weebcentral") return "WeebCentral";
    if (id === "webtoons") return "Webtoons";
    if (id.startsWith("mangadex")) return "MangaDex";
    return id;
  };

  const variants: SourceVariant[] = [];
  if (data.chapters.length > 0) {
    variants.push({
      sourceId: data.sourceId,
      sourceName: sourceLabel(data.sourceId),
      mangaId: data.id,
      chapters: data.chapters,
    });
  }

  // Always gather matching sources so the user gets complete chapters + multi-source switching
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
      srcId: string,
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

    const matchResults = await Promise.all([
      sourceId !== "asurascans"
        ? searchAndPick("asurascans", (q) => browseAsura({ mode: "search", query: q, page: 1 }))
        : Promise.resolve(null),
      sourceId !== "thunderscans"
        ? searchAndPick("thunderscans", (q) => browseThunderScans({ mode: "search", query: q, page: 1 }))
        : Promise.resolve(null),
      sourceId !== "weebcentral"
        ? searchAndPick("weebcentral", (q) => browseWeebCentral({ mode: "search", query: q, page: 1 }))
        : Promise.resolve(null),
      sourceId !== "webtoons"
        ? searchAndPick("webtoons", (q) => browseWebtoons({ mode: "search", query: q, page: 1 }))
        : Promise.resolve(null),
      !isMdPrimary
        ? searchAndPick("mangadex", (q) => browseMangaDex({ sourceId: "mangadex", mode: "search", query: q, page: 1 }))
        : Promise.resolve(null),
    ]);

    await Promise.all(
      matchResults.map(async (match) => {
        if (!match) return;
        try {
          let altDetails: MangaDetails | null = null;
          if (match.sourceId === "asurascans") altDetails = await getAsuraDetails(match.id);
          else if (match.sourceId === "thunderscans") altDetails = await getThunderDetails(match.id);
          else if (match.sourceId === "weebcentral") altDetails = await getWeebCentralDetails(match.id);
          else if (match.sourceId === "webtoons") altDetails = await getWebtoonsDetails(match.id);
          else if (match.sourceId === "mangadex") altDetails = await getMangaDexDetails(match.id, "mangadex");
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

  detailsCache.set(key, { at: Date.now(), data });
  return data;
}

export async function getChapterPages(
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
