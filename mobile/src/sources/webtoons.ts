import { fetchSource } from "./requests";
import type {
  BrowseResult,
  Chapter,
  MangaDetails,
  MangaItem,
  PageItem,
} from "../types";

const BASE = "https://www.webtoons.com";
const MOBILE = "https://m.webtoons.com";
const DESKTOP_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const MOBILE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15";
const IMG_HEADERS = { Referer: `${BASE}/`, "User-Agent": DESKTOP_UA };

function decodeHtml(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&rsquo;/g, "’")
    .replace(/&lsquo;/g, "‘")
    .replace(/&ldquo;/g, "“")
    .replace(/&rdquo;/g, "”")
    .replace(/&nbsp;/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .trim();
}

export async function browseWebtoons(params: {
  mode: "popular" | "latest" | "search";
  query?: string;
  page: number;
}): Promise<BrowseResult> {
  if (params.page > 1 && params.mode !== "search") {
    return { items: [], hasNextPage: false, page: params.page };
  }

  let url = `${BASE}/en/originals`;
  if (params.mode === "search" && params.query?.trim()) {
    url = `${BASE}/en/search?keyword=${encodeURIComponent(params.query.trim())}`;
  } else if (params.mode === "popular") {
    url = `${BASE}/en/ranking/popular`;
  }

  const res = await fetchSource(url, { headers: { "User-Agent": DESKTOP_UA } });
  if (!res.ok) return { items: [], hasNextPage: false, page: params.page };
  const html = await res.text();

  const items: MangaItem[] = [];
  const seen = new Set<string>();
  const re =
    /<a[^>]+href="https:\/\/www\.webtoons\.com\/en\/([^"/]+)\/([^"/]+)\/list\?title_no=(\d+)"[^>]*>([\s\S]*?)<\/a>/g;

  for (const m of html.matchAll(re)) {
    const genre = m[1];
    const slug = m[2];
    const titleNo = m[3];
    const inner = m[4];
    if (seen.has(titleNo)) continue;
    seen.add(titleNo);

    const imgMatch =
      inner.match(/data-url="([^"]+)"/) ?? inner.match(/<img[^>]+src="([^"]+)"/);
    const coverUrl = imgMatch ? decodeHtml(imgMatch[1]) : "";
    const subjMatch =
      inner.match(/class="[^"]*(?:subj|title|name)[^"]*"[^>]*>([\s\S]*?)<\/(?:p|span|strong|div|h\d)>/) ??
      inner.match(/alt="([^"]+)"/);
    const title = decodeHtml(
      (subjMatch ? subjMatch[1].replace(/<[^>]+>/g, "") : slug.replace(/-/g, " ")) ||
        `Webtoon #${titleNo}`
    );

    items.push({
      id: titleNo,
      sourceId: "webtoons",
      title,
      coverUrl,
      coverHeaders: IMG_HEADERS,
      status: "ongoing",
      tags: [genre, "Webtoon"],
      isWebtoon: true,
      webUrl: `${BASE}/en/${genre}/${slug}/list?title_no=${titleNo}`,
    });
  }

  return { items: items.slice(0, 30), hasNextPage: false, page: params.page };
}

export async function getWebtoonsDetails(mangaId: string): Promise<MangaDetails> {
  const [listRes, epRes] = await Promise.all([
    fetchSource(`${BASE}/en/a/b/list?title_no=${encodeURIComponent(mangaId)}`, {
      headers: { "User-Agent": DESKTOP_UA },
    }),
    fetchSource(
      `${MOBILE}/api/v1/webtoon/${encodeURIComponent(mangaId)}/episodes?pageSize=500`,
      { headers: { "User-Agent": MOBILE_UA, Referer: `${MOBILE}/` } }
    ),
  ]);
  if (!listRes.ok) throw new Error(`Webtoons error (${listRes.status})`);
  const html = await listRes.text();

  const ogTitle = html.match(/<meta property="og:title" content="([^"]+)"/);
  const ogDesc = html.match(/<meta property="og:description" content="([^"]+)"/);
  const ogImg = html.match(/<meta property="og:image" content="([^"]+)"/);

  let chapters: Chapter[] = [];
  if (epRes.ok) {
    const epJson = (await epRes.json()) as {
      result?: {
        episodeList?: Array<{
          episodeNo: number;
          episodeTitle: string;
          exposureDateMillis?: number;
        }>;
      };
    };
    chapters = (epJson.result?.episodeList ?? [])
      .sort((a, b) => b.episodeNo - a.episodeNo)
      .map((ep) => ({
        id: `${mangaId}_${ep.episodeNo}`,
        mangaId,
        sourceId: "webtoons",
        title: ep.episodeTitle || `Episode ${ep.episodeNo}`,
        chapterNumber: ep.episodeNo,
        lang: "en",
        scanlator: "Webtoons.com",
        publishedAt: ep.exposureDateMillis
          ? new Date(ep.exposureDateMillis).toISOString()
          : undefined,
      }));
  }

  return {
    id: mangaId,
    sourceId: "webtoons",
    title: ogTitle ? decodeHtml(ogTitle[1]) : `Webtoon #${mangaId}`,
    coverUrl: ogImg ? decodeHtml(ogImg[1]) : "",
    coverHeaders: IMG_HEADERS,
    status: "ongoing",
    tags: ["Webtoon", "Official"],
    isWebtoon: true,
    webUrl: `${BASE}/en/a/b/list?title_no=${mangaId}`,
    description: ogDesc ? decodeHtml(ogDesc[1]) : "Official Webtoon series.",
    chapters,
  };
}

export async function getWebtoonsPages(chapterId: string): Promise<PageItem[]> {
  const [titleNo, episodeNo] = chapterId.split("_");
  if (!titleNo || !episodeNo) throw new Error("Invalid Webtoons chapter");
  const url = `${BASE}/en/a/b/c/viewer?title_no=${encodeURIComponent(
    titleNo
  )}&episode_no=${encodeURIComponent(episodeNo)}`;
  const res = await fetchSource(url, { headers: { "User-Agent": DESKTOP_UA } });
  if (!res.ok) throw new Error(`Webtoons viewer error (${res.status})`);
  const html = await res.text();
  const sec = html.match(/id="_imageList"[\s\S]*?<\/div>/)?.[0] ?? html;
  const urls = Array.from(
    sec.matchAll(/data-url="(https:\/\/webtoon-phinf\.pstatic\.net[^"]+)"/g)
  ).map((m) => m[1]);

  return urls.map((u, index) => ({
    index,
    url: u,
    headers: IMG_HEADERS,
  }));
}