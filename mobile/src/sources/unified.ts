import type {
  BrowseResult,
  FormatFilter,
  MangaDetails,
  MangaItem,
  PageItem,
} from "../types";
import { browseAsura, getAsuraDetails, getAsuraPages } from "./asurascans";
import {
  browseMangaDex,
  getMangaDexDetails,
  getMangaDexPages,
} from "./mangadex";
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
  { id: "group-lht", groupId: "24adf288-d0e3-4d34-b342-bf8c189aacaa" },
];

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, "")
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]+/g, " ")
    .trim();
}

export async function browseUnified(params: {
  mode: "popular" | "latest" | "search";
  format: FormatFilter;
  query?: string;
  page: number;
}): Promise<BrowseResult> {
  const { mode, format, query, page } = params;
  const tasks: Array<Promise<BrowseResult>> = [];

  if (format === "all" || format === "manhwa") {
    tasks.push(browseWebtoons({ mode, query, page }));
    tasks.push(browseAsura({ mode, query, page }));
    tasks.push(
      browseMangaDex({
        sourceId: "mangadex-manhwa",
        mode,
        query,
        page,
        originalLanguages: ["ko"],
      })
    );
  }

  if (format === "all" || format === "manga") {
    tasks.push(
      browseMangaDex({
        sourceId: "mangadex-manga",
        mode,
        query,
        page,
        originalLanguages: ["ja"],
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
      })
    );
  }

  if (format === "all") {
    tasks.push(
      browseMangaDex({ sourceId: "mangadex", mode, query, page })
    );
  }

  if (mode === "latest") {
    const start = ((page - 1) * 3) % ACTIVE_GROUPS.length;
    const slice = [
      ...ACTIVE_GROUPS.slice(start, start + 3),
      ...ACTIVE_GROUPS.slice(0, Math.max(0, 3 - (ACTIVE_GROUPS.length - start))),
    ];
    for (const g of slice) {
      tasks.push(
        browseMangaDex({
          sourceId: g.id,
          mode,
          query,
          page,
          groupId: g.groupId,
        })
      );
    }
  }

  const settled = await Promise.allSettled(tasks);
  const seen = new Set<string>();
  const items: MangaItem[] = [];
  let hasNextPage = false;

  for (const res of settled) {
    if (res.status !== "fulfilled") continue;
    if (res.value.hasNextPage) hasNextPage = true;
    for (const item of res.value.items) {
      if (format === "manhwa" && !item.isWebtoon) continue;
      if (format === "manga" && item.isWebtoon) continue;
      const key = normalizeTitle(item.title) || `${item.sourceId}:${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(item);
    }
  }

  return { items, hasNextPage, page };
}

export async function getMangaDetails(
  sourceId: string,
  mangaId: string
): Promise<MangaDetails> {
  if (sourceId === "webtoons") return getWebtoonsDetails(mangaId);
  if (sourceId === "asurascans") return getAsuraDetails(mangaId);
  return getMangaDexDetails(mangaId, sourceId);
}

export async function getChapterPages(
  sourceId: string,
  chapterId: string
): Promise<PageItem[]> {
  if (sourceId === "webtoons") return getWebtoonsPages(chapterId);
  if (sourceId === "asurascans") return getAsuraPages(chapterId);
  return getMangaDexPages(chapterId);
}