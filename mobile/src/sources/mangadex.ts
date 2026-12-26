import { fetchSource } from "./requests";
import type {
  BrowseResult,
  Chapter,
  MangaDetails,
  MangaItem,
  PageItem,
} from "../types";

const API = "https://api.mangadex.org";
const UPLOADS = "https://uploads.mangadex.org";
const HEADERS = {
  "User-Agent": "KuroReader-Android/1.0",
  Accept: "application/json",
};

interface MdRel {
  id: string;
  type: string;
  attributes?: Record<string, unknown>;
}

interface MdManga {
  id: string;
  attributes: {
    title: Record<string, string>;
    description?: Record<string, string>;
    originalLanguage?: string;
    status?: string;
    tags?: Array<{ attributes: { name: Record<string, string> } }>;
  };
  relationships: MdRel[];
}

interface MdChapter {
  id: string;
  attributes: {
    title?: string | null;
    chapter?: string | null;
    translatedLanguage: string;
    readableAt?: string;
    publishAt?: string;
    pages?: number;
    externalUrl?: string | null;
  };
  relationships: MdRel[];
}

function pickText(map?: Record<string, string>, fallback = ""): string {
  if (!map) return fallback;
  return (
    map.en ||
    map["ja-ro"] ||
    map["ko-ro"] ||
    Object.values(map)[0] ||
    fallback
  );
}

function mapManga(m: MdManga, sourceId: string): MangaItem {
  const coverRel = m.relationships.find((r) => r.type === "cover_art");
  const fileName = coverRel?.attributes?.fileName as string | undefined;
  const authorRel = m.relationships.find((r) => r.type === "author");
  const tags =
    m.attributes.tags?.map((t) => pickText(t.attributes?.name)).filter(Boolean) ??
    [];
  const orig = m.attributes.originalLanguage;
  return {
    id: m.id,
    sourceId,
    title: pickText(m.attributes.title, "Untitled"),
    coverUrl: fileName ? `${UPLOADS}/covers/${m.id}/${fileName}.512.jpg` : "",
    coverHeaders: { "User-Agent": "KuroReader-Android/1.0" },
    author: authorRel?.attributes?.name as string | undefined,
    status: (m.attributes.status as MangaItem["status"]) ?? "unknown",
    tags: tags.slice(0, 6),
    isWebtoon: orig === "ko" || orig === "zh" || orig === "zh-hk",
    webUrl: `https://mangadex.org/title/${m.id}`,
  };
}

export async function browseMangaDex(params: {
  sourceId: string;
  mode: "popular" | "latest" | "search";
  query?: string;
  page: number;
  originalLanguages?: string[];
  groupId?: string;
  status?: "ongoing" | "completed" | "hiatus" | "cancelled";
}): Promise<BrowseResult> {
  const { sourceId, mode, query, page, originalLanguages, groupId, status } = params;

  if (groupId && mode !== "search") {
    const chUrl = new URL(`${API}/chapter`);
    chUrl.searchParams.set("limit", "50");
    chUrl.searchParams.set("offset", String((page - 1) * 50));
    chUrl.searchParams.append("groups[]", groupId);
    chUrl.searchParams.append("translatedLanguage[]", "en");
    chUrl.searchParams.set("order[readableAt]", "desc");
    chUrl.searchParams.append("contentRating[]", "safe");
    chUrl.searchParams.append("contentRating[]", "suggestive");

    const chRes = await fetchSource(chUrl.toString(), { headers: HEADERS });
    if (!chRes.ok) return { items: [], hasNextPage: false, page };
    const chData = (await chRes.json()) as { data: MdChapter[]; total?: number };
    const ids = Array.from(
      new Set(
        (chData.data ?? [])
          .map((c) => c.relationships.find((r) => r.type === "manga")?.id)
          .filter((id): id is string => Boolean(id))
      )
    ).slice(0, 20);
    if (ids.length === 0) return { items: [], hasNextPage: false, page };

    const mUrl = new URL(`${API}/manga`);
    mUrl.searchParams.set("limit", "20");
    mUrl.searchParams.append("includes[]", "cover_art");
    mUrl.searchParams.append("includes[]", "author");
    for (const id of ids) mUrl.searchParams.append("ids[]", id);

    const mRes = await fetchSource(mUrl.toString(), { headers: HEADERS });
    if (!mRes.ok) return { items: [], hasNextPage: false, page };
    const mData = (await mRes.json()) as { data: MdManga[] };
    const mapped = (mData.data ?? []).map((m) => mapManga(m, sourceId));
    return {
      items: status ? mapped.filter((m) => m.status === status) : mapped,
      hasNextPage: page * 50 < (chData.total ?? 0),
      page,
    };
  }

  const limit = 24;
  const offset = (page - 1) * limit;
  const url = new URL(`${API}/manga`);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("offset", String(offset));
  url.searchParams.append("includes[]", "cover_art");
  url.searchParams.append("includes[]", "author");
  url.searchParams.append("contentRating[]", "safe");
  url.searchParams.append("contentRating[]", "suggestive");
  url.searchParams.set("hasAvailableChapters", "true");
  url.searchParams.append("availableTranslatedLanguage[]", "en");

  if (originalLanguages?.length) {
    for (const l of originalLanguages) {
      url.searchParams.append("originalLanguage[]", l);
    }
  }
  if (status) {
    url.searchParams.append("status[]", status);
  }

  if (mode === "search" && query?.trim()) {
    url.searchParams.set("title", query.trim());
    url.searchParams.set("order[relevance]", "desc");
  } else if (mode === "latest") {
    url.searchParams.set("order[latestUploadedChapter]", "desc");
  } else {
    url.searchParams.set("order[followedCount]", "desc");
  }

  const res = await fetchSource(url.toString(), { headers: HEADERS });
  if (!res.ok) return { items: [], hasNextPage: false, page };
  const data = (await res.json()) as { data: MdManga[]; total: number };
  return {
    items: (data.data ?? []).map((m) => mapManga(m, sourceId)),
    hasNextPage: offset + limit < (data.total ?? 0),
    page,
  };
}

export async function getMangaDexDetails(
  mangaId: string,
  sourceId = "mangadex"
): Promise<MangaDetails> {
  const detailUrl = new URL(`${API}/manga/${mangaId}`);
  detailUrl.searchParams.append("includes[]", "cover_art");
  detailUrl.searchParams.append("includes[]", "author");
  detailUrl.searchParams.append("includes[]", "artist");

  const feedUrl = new URL(`${API}/manga/${mangaId}/feed`);
  feedUrl.searchParams.set("limit", "500");
  feedUrl.searchParams.set("order[chapter]", "desc");
  feedUrl.searchParams.append("includes[]", "scanlation_group");
  feedUrl.searchParams.append("translatedLanguage[]", "en");
  feedUrl.searchParams.append("contentRating[]", "safe");
  feedUrl.searchParams.append("contentRating[]", "suggestive");

  const [dRes, fRes] = await Promise.all([
    fetchSource(detailUrl.toString(), { headers: HEADERS }),
    fetchSource(feedUrl.toString(), { headers: HEADERS }),
  ]);
  if (!dRes.ok) throw new Error(`MangaDex error (${dRes.status})`);

  const dJson = (await dRes.json()) as { data: MdManga };
  const base = mapManga(dJson.data, sourceId);
  const artistRel = dJson.data.relationships.find((r) => r.type === "artist");

  let chapters: Chapter[] = [];
  if (fRes.ok) {
    const fJson = (await fRes.json()) as { data: MdChapter[]; total?: number };
    const allRaw = [...(fJson.data ?? [])];
    if ((fJson.total ?? 0) > 500) {
      feedUrl.searchParams.set("offset", "500");
      const fRes2 = await fetchSource(feedUrl.toString(), { headers: HEADERS }).catch(() => null);
      if (fRes2 && fRes2.ok) {
        const fJson2 = (await fRes2.json()) as { data: MdChapter[] };
        allRaw.push(...(fJson2.data ?? []));
      }
    }
    chapters = allRaw
      .filter((c) => !c.attributes.externalUrl && (c.attributes.pages ?? 0) > 0)
      .map((c) => {
        const group = c.relationships.find((r) => r.type === "scanlation_group");
        const num = c.attributes.chapter ? parseFloat(c.attributes.chapter) : null;
        const chLabel = c.attributes.chapter ? `Ch. ${c.attributes.chapter}` : "Oneshot";
        return {
          id: c.id,
          mangaId,
          sourceId,
          title: c.attributes.title ? `${chLabel} - ${c.attributes.title}` : chLabel,
          chapterNumber: num !== null && !Number.isNaN(num) ? num : null,
          lang: "en",
          scanlator: (group?.attributes?.name as string | undefined) ?? "Scanlation",
          publishedAt: c.attributes.readableAt ?? c.attributes.publishAt,
        };
      });
  }

  return {
    ...base,
    description: pickText(dJson.data.attributes.description, "No synopsis available."),
    artist: artistRel?.attributes?.name as string | undefined,
    chapters,
  };
}

export async function getMangaDexPages(chapterId: string): Promise<PageItem[]> {
  const res = await fetchSource(`${API}/at-home/server/${chapterId}`, { headers: HEADERS });
  if (!res.ok) throw new Error(`MangaDex pages error (${res.status})`);
  const data = (await res.json()) as {
    baseUrl: string;
    chapter: { hash: string; data: string[]; dataSaver: string[] };
  };
  const files = data.chapter.data?.length ? data.chapter.data : data.chapter.dataSaver;
  const quality = data.chapter.data?.length ? "data" : "data-saver";
  return files.map((file, index) => ({
    index,
    url: `${data.baseUrl}/${quality}/${data.chapter.hash}/${file}`,
    headers: { "User-Agent": "KuroReader-Android/1.0" },
  }));
}