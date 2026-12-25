import type {
  BrowseParams,
  BrowseResult,
  Chapter,
  MangaDetails,
  MangaItem,
  PageItem,
  SourceInfo,
} from "../types";
import { type MangaSource, proxyImageUrl } from "./base";

const WEBTOONS_BASE = "https://www.webtoons.com";
const WEBTOONS_MOBILE = "https://m.webtoons.com";
const DESKTOP_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const MOBILE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .trim();
}

function parseWebtoonCards(html: string): MangaItem[] {
  const items: MangaItem[] = [];
  const seen = new Set<string>();

  // Match anchor blocks containing list?title_no=
  const cardRegex =
    /<a[^>]+href="https:\/\/www\.webtoons\.com\/en\/([^"/]+)\/([^"/]+)\/list\?title_no=(\d+)"[^>]*>([\s\S]*?)<\/a>/g;

  for (const match of html.matchAll(cardRegex)) {
    const genre = match[1];
    const slug = match[2];
    const titleNo = match[3];
    const inner = match[4];

    if (seen.has(titleNo)) continue;
    seen.add(titleNo);

    const imgMatch =
      inner.match(/data-url="([^"]+)"/) ?? inner.match(/<img[^>]+src="([^"]+)"/);
    const coverRaw = imgMatch ? decodeHtmlEntities(imgMatch[1]) : "";

    const subjMatch =
      inner.match(/class="[^"]*(?:subj|title|name)[^"]*"[^>]*>([\s\S]*?)<\/(?:p|span|strong|div|h\d)>/) ??
      inner.match(/alt="([^"]+)"/);
    const rawTitle = subjMatch
      ? subjMatch[1].replace(/<[^>]+>/g, "")
      : slug.replace(/-/g, " ");
    const title = decodeHtmlEntities(rawTitle) || `Webtoon #${titleNo}`;

    const authorMatch = inner.match(
      /class="[^"]*author[^"]*"[^>]*>([\s\S]*?)<\/(?:p|span|div)>/
    );
    const author = authorMatch
      ? decodeHtmlEntities(authorMatch[1].replace(/<[^>]+>/g, ""))
      : undefined;

    items.push({
      id: titleNo,
      sourceId: "webtoons",
      title,
      coverUrl: coverRaw ? proxyImageUrl(coverRaw, `${WEBTOONS_BASE}/`) : "",
      author,
      status: "ongoing",
      tags: [genre.charAt(0).toUpperCase() + genre.slice(1), "Webtoon"],
      isWebtoon: true,
    });
  }

  return items;
}

export class WebtoonsSource implements MangaSource {
  info: SourceInfo = {
    id: "webtoons",
    name: "Webtoons.com",
    lang: "EN",
    icon: "WT",
    description: "Official English Webtoon Originals & Canvas series.",
    supportsLatest: true,
    baseUrl: WEBTOONS_BASE,
  };

  async browse(params: BrowseParams): Promise<BrowseResult> {
    const page = Math.max(1, params.page ?? 1);
    if (page > 1 && params.mode !== "search") {
      return { items: [], hasNextPage: false, page };
    }

    let url = `${WEBTOONS_BASE}/en/originals`;
    if (params.mode === "search" && params.query?.trim()) {
      url = `${WEBTOONS_BASE}/en/search?keyword=${encodeURIComponent(
        params.query.trim()
      )}`;
    } else if (params.mode === "popular") {
      url = `${WEBTOONS_BASE}/en/ranking/popular`;
    }

    const res = await fetch(url, {
      headers: { "User-Agent": DESKTOP_UA },
      next: { revalidate: 300 },
    });
    if (!res.ok) {
      throw new Error(`Webtoons browse failed (${res.status})`);
    }
    const html = await res.text();
    const items = parseWebtoonCards(html).slice(0, 36);

    return {
      items,
      hasNextPage: false,
      page,
    };
  }

  async getMangaDetails(mangaId: string): Promise<MangaDetails> {
    const [listRes, epRes] = await Promise.all([
      fetch(`${WEBTOONS_BASE}/en/a/b/list?title_no=${encodeURIComponent(mangaId)}`, {
        headers: { "User-Agent": DESKTOP_UA },
        next: { revalidate: 300 },
      }),
      fetch(
        `${WEBTOONS_MOBILE}/api/v1/webtoon/${encodeURIComponent(
          mangaId
        )}/episodes?pageSize=200`,
        {
          headers: {
            "User-Agent": MOBILE_UA,
            Referer: `${WEBTOONS_MOBILE}/`,
          },
          next: { revalidate: 180 },
        }
      ),
    ]);

    if (!listRes.ok) {
      throw new Error(`Webtoons details failed (${listRes.status})`);
    }
    const html = await listRes.text();

    const ogTitle = html.match(/<meta property="og:title" content="([^"]+)"/);
    const ogDesc = html.match(
      /<meta property="og:description" content="([^"]+)"/
    );
    const ogImage = html.match(/<meta property="og:image" content="([^"]+)"/);
    const authorMatch = html.match(
      /class="author_area"[\s\S]*?>([\s\S]*?)<\/div>/
    );

    const title = ogTitle
      ? decodeHtmlEntities(ogTitle[1])
      : `Webtoon #${mangaId}`;
    const description = ogDesc
      ? decodeHtmlEntities(ogDesc[1])
      : "Official Webtoon series.";
    const coverRaw = ogImage ? decodeHtmlEntities(ogImage[1]) : "";
    const author = authorMatch
      ? decodeHtmlEntities(authorMatch[1].replace(/<[^>]+>/g, ""))
          .replace(/\s+/g, " ")
          .trim()
      : undefined;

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
      const list = epJson.result?.episodeList ?? [];
      chapters = list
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
      title,
      coverUrl: coverRaw ? proxyImageUrl(coverRaw, `${WEBTOONS_BASE}/`) : "",
      author,
      status: "ongoing",
      tags: ["Webtoon", "Official"],
      isWebtoon: true,
      description,
      chapters,
    };
  }

  async getChapterPages(chapterId: string): Promise<PageItem[]> {
    const [titleNo, episodeNo] = chapterId.split("_");
    if (!titleNo || !episodeNo) {
      throw new Error("Invalid Webtoons chapter ID");
    }

    const viewerUrl = `${WEBTOONS_BASE}/en/a/b/c/viewer?title_no=${encodeURIComponent(
      titleNo
    )}&episode_no=${encodeURIComponent(episodeNo)}`;

    const res = await fetch(viewerUrl, {
      headers: { "User-Agent": DESKTOP_UA },
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`Webtoons viewer failed (${res.status})`);
    }
    const html = await res.text();
    const sectionMatch = html.match(/id="_imageList"[\s\S]*?<\/div>/);
    const section = sectionMatch ? sectionMatch[0] : html;

    const urls = Array.from(
      section.matchAll(/data-url="(https:\/\/webtoon-phinf\.pstatic\.net[^"]+)"/g)
    ).map((m) => m[1]);

    return urls.map((url, index) => ({
      index,
      url: proxyImageUrl(url, `${WEBTOONS_BASE}/`),
      referer: `${WEBTOONS_BASE}/`,
    }));
  }
}