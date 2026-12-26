import AsyncStorage from "@react-native-async-storage/async-storage";
export interface AniListAnimeAdaptation {
  id: number;
  title: string;
  romajiTitle?: string;
  coverUrl: string;
  bannerUrl?: string;
  status?: string;
  episodes?: number | null;
  averageScore?: number | null;
  siteUrl: string;
}

export interface AniListMangaInfo {
  id: number;
  title: string;
  romajiTitle?: string;
  nativeTitle?: string;
  altTitles: string[];
  coverUrl: string;
  bannerUrl?: string;
  averageScore?: number | null;
  popularity?: number | null;
  siteUrl: string;
  animeAdaptation?: AniListAnimeAdaptation | null;
}

const ANILIST_ENDPOINT = "https://graphql.anilist.co";
const cache = new Map<string, AniListMangaInfo | null>();
const CACHE_STORAGE_KEY = "kuro.mobile.anilist.meta.v1";
let hydration: Promise<void> | undefined;

export function hydrateAniListCache(): Promise<void> {
  return hydration ??= readCache();
}

async function readCache() {
  try {
    const raw = await AsyncStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, AniListMangaInfo | null>;
    for (const [k, v] of Object.entries(parsed)) {
      if (!cache.has(k)) cache.set(k, v);
    }
  } catch {
    // ignore
  }
}

function persistAniListCache() {
  try {
    const obj: Record<string, AniListMangaInfo | null> = {};
    let count = 0;
    for (const [k, v] of cache.entries()) {
      if (v) {
        obj[k] = v;
        count++;
        if (count >= 250) break;
      }
    }
    void AsyncStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // ignore
  }
}

const QUERY = `
query ($search: String) {
  Media(search: $search, type: MANGA, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
    id
    title {
      english
      romaji
      native
    }
    synonyms
    coverImage {
      extraLarge
      large
    }
    bannerImage
    averageScore
    popularity
    siteUrl
    relations {
      edges {
        relationType
        node {
          id
          type
          title {
            english
            romaji
          }
          coverImage {
            extraLarge
            large
          }
          bannerImage
          status
          episodes
          averageScore
          siteUrl
        }
      }
    }
  }
}
`;

function cleanTitle(raw: string): string {
  return raw
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildAltTitles(
  primary: string,
  romaji?: string,
  native?: string,
  synonyms?: string[]
): string[] {
  const seen = new Set<string>([primary.toLowerCase()]);
  const out: string[] = [];
  for (const candidate of [romaji, native, ...(synonyms ?? [])]) {
    const trimmed = candidate?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

const lookups = new Map<string, Promise<AniListMangaInfo | null>>();

export function fetchAniListInfo(title: string) {
  const key = cleanTitle(title).toLowerCase();
  const running = lookups.get(key);
  if (running) return running;
  const result = lookupTitle(title).finally(() => lookups.delete(key));
  lookups.set(key, result);
  return result;
}

async function lookupTitle(
  rawTitle: string
): Promise<AniListMangaInfo | null> {
  const search = cleanTitle(rawTitle);
  if (!search) return null;

  const key = search.toLowerCase();
  if (cache.has(key)) return cache.get(key) ?? null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        query: QUERY,
        variables: { search },
      }),
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: {
        Media?: {
          id: number;
          title?: { english?: string; romaji?: string; native?: string };
          synonyms?: string[];
          coverImage?: { extraLarge?: string; large?: string };
          bannerImage?: string;
          averageScore?: number | null;
          popularity?: number | null;
          siteUrl?: string;
          relations?: {
            edges?: Array<{
              relationType?: string;
              node?: {
                id: number;
                type?: string;
                title?: { english?: string; romaji?: string };
                coverImage?: { extraLarge?: string; large?: string };
                bannerImage?: string;
                status?: string;
                episodes?: number | null;
                averageScore?: number | null;
                siteUrl?: string;
              };
            }>;
          };
        };
      };
    };

    const m = json.data?.Media;
    if (!m) {
      cache.set(key, null);
      return null;
    }

    const edges = m.relations?.edges ?? [];
    const animeEdge =
      edges.find(
        (e) => e.relationType === "ADAPTATION" && e.node?.type === "ANIME"
      ) ?? edges.find((e) => e.node?.type === "ANIME");

    const animeNode = animeEdge?.node;
    const animeAdaptation: AniListAnimeAdaptation | null = animeNode
      ? {
          id: animeNode.id,
          title:
            animeNode.title?.english ||
            animeNode.title?.romaji ||
            "Anime Adaptation",
          romajiTitle: animeNode.title?.romaji,
          coverUrl:
            animeNode.coverImage?.extraLarge ||
            animeNode.coverImage?.large ||
            "",
          bannerUrl: animeNode.bannerImage ?? undefined,
          status: animeNode.status,
          episodes: animeNode.episodes,
          averageScore: animeNode.averageScore,
          siteUrl:
            animeNode.siteUrl || `https://anilist.co/anime/${animeNode.id}`,
        }
      : null;

    const primaryTitle = m.title?.english || m.title?.romaji || search;
    const result: AniListMangaInfo = {
      id: m.id,
      title: primaryTitle,
      romajiTitle: m.title?.romaji,
      nativeTitle: m.title?.native,
      altTitles: buildAltTitles(
        primaryTitle,
        m.title?.romaji,
        m.title?.native,
        m.synonyms
      ),
      coverUrl: m.coverImage?.extraLarge || m.coverImage?.large || "",
      bannerUrl: m.bannerImage ?? undefined,
      averageScore: m.averageScore,
      popularity: m.popularity,
      siteUrl: m.siteUrl || `https://anilist.co/manga/${m.id}`,
      animeAdaptation,
    };

    cache.set(key, result);
    return result;
  } catch {
    return null;
  }
}

export async function enrichWithAniList<
  T extends { title: string; coverUrl: string; coverHeaders?: Record<string, string> }
>(items: T[], maxItems = 48): Promise<T[]> {
  if (items.length === 0) return items;

  await hydrateAniListCache();
  const targetSlice = items.slice(0, maxItems);
  const seen = new Set<string>();
  const uncached: Array<{ idx: number; search: string; key: string }> = [];

  for (let i = 0; i < targetSlice.length; i++) {
    const search = cleanTitle(targetSlice[i].title);
    const key = search.toLowerCase();
    if (search && !cache.has(key) && !seen.has(key)) {
      seen.add(key);
      uncached.push({ idx: i, search, key });
    }
  }

  for (let start = 0; start < uncached.length; start += 12) {
    const chunk = uncached.slice(start, start + 12);
    try {
      const varDefs = chunk.map((_, i) => `$s${i}: String`).join(", ");
      const fields = chunk
        .map(
          (_, i) => `
          m${i}: Page(page: 1, perPage: 1) {
            media(search: $s${i}, type: MANGA, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
              id
              title { english romaji native }
              synonyms
              coverImage { extraLarge large }
              averageScore
              siteUrl
            }
          }`
        )
        .join("\n");
      const query = `query (${varDefs}) { ${fields} }`;
      const variables: Record<string, string> = {};
      chunk.forEach((u, i) => {
        variables[`s${i}`] = u.search;
      });

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(ANILIST_ENDPOINT, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ query, variables }),
      });
      clearTimeout(timer);

      if (res.ok) {
        const json = (await res.json()) as {
          data?: Record<
            string,
            {
              media?: Array<{
                id: number;
                title?: { english?: string; romaji?: string; native?: string };
                synonyms?: string[];
                coverImage?: { extraLarge?: string; large?: string };
                averageScore?: number | null;
                siteUrl?: string;
              }>;
            } | null
          >;
        };
        chunk.forEach((u, i) => {
          const m = json.data?.[`m${i}`]?.media?.[0];
          if (!m) {
            cache.set(u.key, null);
            return;
          }
          const primary = m.title?.english || m.title?.romaji || u.search;
          cache.set(u.key, {
            id: m.id,
            title: primary,
            romajiTitle: m.title?.romaji,
            nativeTitle: m.title?.native,
            altTitles: buildAltTitles(
              primary,
              m.title?.romaji,
              m.title?.native,
              m.synonyms
            ),
            coverUrl: m.coverImage?.extraLarge || m.coverImage?.large || "",
            averageScore: m.averageScore,
            siteUrl: m.siteUrl || `https://anilist.co/manga/${m.id}`,
          });
        });
        persistAniListCache();
      }
    } catch {
      // Keep source metadata on network error/timeout
    }
  }

  return items.map((item) => {
    const search = cleanTitle(item.title);
    const info = search ? cache.get(search.toLowerCase()) : null;
    if (!info) return item;
    return {
      ...item,
      title: info.title || item.title,
      coverUrl: info.coverUrl || item.coverUrl,
      coverHeaders: info.coverUrl ? undefined : item.coverHeaders,
    };
  });
}
export const ANILIST_CLIENT_ID = "61561";
export const ANILIST_REDIRECT_URI = "https://kuro-reader.vercel.app/api/anilist/callback";

export function getAniListOAuthUrl(state: "web" | "mobile"): string {
  const qs = new URLSearchParams({
    client_id: ANILIST_CLIENT_ID,
    redirect_uri: ANILIST_REDIRECT_URI,
    response_type: "code",
    state,
  });
  return `https://anilist.co/api/v2/oauth/authorize?${qs.toString()}`;
}

export function parseChapterProgress(
  chapterNumber: number | null | undefined,
  title: string
): number | null {
  if (typeof chapterNumber === "number" && Number.isFinite(chapterNumber) && chapterNumber > 0) {
    return Math.floor(chapterNumber);
  }
  const m = title.match(/(?:ch(?:apter)?|ep(?:isode)?)\s*\.?\s*(\d+)/i) ?? title.match(/\b(\d+)\b/);
  if (m && m[1]) {
    const n = parseInt(m[1], 10);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

const SAVE_PROGRESS_MUTATION = `
mutation ($mediaId: Int, $progress: Int, $status: MediaListStatus) {
  SaveMediaListEntry(mediaId: $mediaId, progress: $progress, status: $status) {
    id
    progress
    status
  }
}
`;

export async function updateAniListProgress(params: {
  token: string;
  mediaId: number;
  progress: number;
  status?: "CURRENT" | "COMPLETED" | "PLANNING" | "PAUSED" | "DROPPED";
}): Promise<boolean> {
  const { token, mediaId, progress, status = "CURRENT" } = params;
  if (!token || !mediaId || progress < 0) return false;
  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        query: SAVE_PROGRESS_MUTATION,
        variables: { mediaId, progress: Math.floor(progress), status },
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
export interface AniListListEntry {
  mediaId: number;
  title: string;
  coverUrl: string;
  progress: number;
  totalChapters: number | null;
  status: "CURRENT" | "COMPLETED" | "PLANNING" | "PAUSED" | "DROPPED" | "REPEATING" | string;
  updatedAt: number;
  siteUrl: string;
}

const USER_LIST_QUERY = `
query {
  Viewer {
    id
    mediaListOptions {
      mangaList {
        sectionOrder
      }
    }
  }
}
`;

const MEDIA_COLLECTION_QUERY = `
query ($userId: Int) {
  MediaListCollection(userId: $userId, type: MANGA) {
    lists {
      entries {
        status
        progress
        updatedAt
        media {
          id
          title {
            english
            romaji
          }
          coverImage {
            extraLarge
            large
          }
          chapters
          siteUrl
        }
      }
    }
  }
}
`;

let userListCache: { token: string; at: number; items: AniListListEntry[] } | null = null;

export async function fetchAniListUserMangaList(
  token: string,
  force = false
): Promise<AniListListEntry[]> {
  if (!token) return [];
  if (
    !force &&
    userListCache &&
    userListCache.token === token &&
    Date.now() - userListCache.at < 2 * 60 * 1000
  ) {
    return userListCache.items;
  }

  try {
    const vRes = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ query: USER_LIST_QUERY }),
    });
    if (!vRes.ok) return [];
    const vJson = (await vRes.json()) as {
      data?: { Viewer?: { id?: number } };
    };
    const userId = vJson.data?.Viewer?.id;
    if (!userId) return [];

    const cRes = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        query: MEDIA_COLLECTION_QUERY,
        variables: { userId },
      }),
    });
    if (!cRes.ok) return [];
    const cJson = (await cRes.json()) as {
      data?: {
        MediaListCollection?: {
          lists?: Array<{
            entries?: Array<{
              status?: string;
              progress?: number;
              updatedAt?: number;
              media?: {
                id: number;
                title?: { english?: string; romaji?: string };
                coverImage?: { extraLarge?: string; large?: string };
                chapters?: number | null;
                siteUrl?: string;
              };
            }>;
          }>;
        };
      };
    };

    const seen = new Set<number>();
    const items: AniListListEntry[] = [];
    for (const list of cJson.data?.MediaListCollection?.lists ?? []) {
      for (const e of list.entries ?? []) {
        const m = e.media;
        if (!m || seen.has(m.id)) continue;
        seen.add(m.id);
        items.push({
          mediaId: m.id,
          title: m.title?.english || m.title?.romaji || "Untitled",
          coverUrl: m.coverImage?.extraLarge || m.coverImage?.large || "",
          progress: e.progress ?? 0,
          totalChapters: m.chapters ?? null,
          status: e.status ?? "CURRENT",
          updatedAt: (e.updatedAt ?? 0) * 1000,
          siteUrl: m.siteUrl || `https://anilist.co/manga/${m.id}`,
        });
      }
    }

    items.sort((a, b) => b.updatedAt - a.updatedAt);
    userListCache = { token, at: Date.now(), items };
    return items;
  } catch {
    return [];
  }
}
export async function fetchAniListById(mediaId: number): Promise<AniListMangaInfo | null> {
  if (!mediaId || Number.isNaN(mediaId)) return null;
  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        query: `query ($id: Int) {
          Media(id: $id, type: MANGA) {
            id
            title { english romaji native }
            synonyms
            coverImage { extraLarge large }
            bannerImage
            averageScore
            popularity
            siteUrl
            relations {
              edges {
                relationType
                node {
                  id type title { english romaji }
                  coverImage { extraLarge large }
                  bannerImage status episodes averageScore siteUrl
                }
              }
            }
          }
        }`,
        variables: { id: mediaId },
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: {
        Media?: {
          id: number;
          title?: { english?: string; romaji?: string; native?: string };
          synonyms?: string[];
          coverImage?: { extraLarge?: string; large?: string };
          bannerImage?: string;
          averageScore?: number | null;
          popularity?: number | null;
          siteUrl?: string;
          relations?: {
            edges?: Array<{
              relationType?: string;
              node?: {
                id: number;
                type?: string;
                title?: { english?: string; romaji?: string };
                coverImage?: { extraLarge?: string; large?: string };
                bannerImage?: string;
                status?: string;
                episodes?: number | null;
                averageScore?: number | null;
                siteUrl?: string;
              };
            }>;
          };
        };
      };
    };
    const m = json.data?.Media;
    if (!m) return null;
    const edges = m.relations?.edges ?? [];
    const animeEdge =
      edges.find((e) => e.relationType === "ADAPTATION" && e.node?.type === "ANIME") ??
      edges.find((e) => e.node?.type === "ANIME");
    const animeNode = animeEdge?.node;
    const primaryTitle = m.title?.english || m.title?.romaji || "Untitled";
    return {
      id: m.id,
      title: primaryTitle,
      romajiTitle: m.title?.romaji,
      nativeTitle: m.title?.native,
      altTitles: buildAltTitles(primaryTitle, m.title?.romaji, m.title?.native, m.synonyms),
      coverUrl: m.coverImage?.extraLarge || m.coverImage?.large || "",
      bannerUrl: m.bannerImage ?? undefined,
      averageScore: m.averageScore,
      popularity: m.popularity,
      siteUrl: m.siteUrl || `https://anilist.co/manga/${m.id}`,
      animeAdaptation: animeNode
        ? {
            id: animeNode.id,
            title: animeNode.title?.english || animeNode.title?.romaji || "Anime Adaptation",
            romajiTitle: animeNode.title?.romaji,
            coverUrl: animeNode.coverImage?.extraLarge || animeNode.coverImage?.large || "",
            bannerUrl: animeNode.bannerImage ?? undefined,
            status: animeNode.status,
            episodes: animeNode.episodes,
            averageScore: animeNode.averageScore,
            siteUrl: animeNode.siteUrl || `https://anilist.co/anime/${animeNode.id}`,
          }
        : null,
    };
  } catch {
    return null;
  }
}
export function applyCachedAniList<
  T extends { title: string; coverUrl: string; coverHeaders?: Record<string, string> }
>(items: T[]): T[] {
  return items.map((item) => {
    const search = cleanTitle(item.title);
    const info = search ? cache.get(search.toLowerCase()) : null;
    if (!info) return item;
    return {
      ...item,
      title: info.title || item.title,
      coverUrl: info.coverUrl || item.coverUrl,
      coverHeaders: info.coverUrl ? undefined : item.coverHeaders,
    };
  });
}