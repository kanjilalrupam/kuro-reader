import { fetchSource } from "./requests";
import type {
  BrowseResult,
  Chapter,
  MangaDetails,
  MangaItem,
  PageItem,
} from "../types";

const BASE = "https://weebcentral.com";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export const pageHeaders = { Referer: BASE + "/", "User-Agent": UA };

function decodeHtml(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .trim();
}

export async function browseWeebCentral(params: {
  mode: "popular" | "latest" | "search";
  query?: string;
  page: number;
}): Promise<BrowseResult> {
  const sort =
    params.mode === "latest"
      ? "Latest+Updates"
      : params.mode === "search"
      ? "Best+Match"
      : "Popularity";
  const offset = (params.page - 1) * 32;
  const q = params.query?.trim() ? encodeURIComponent(params.query.trim()) : "";
  const url = `${BASE}/search/data?text=${q}&sort=${sort}&order=Descending&official=Any&anime=Any&adult=Any&display_mode=Full+Display&offset=${offset}`;

  try {
    const res = await fetchSource(url, { headers: { "User-Agent": UA } });
    if (!res.ok) return { items: [], hasNextPage: false, page: params.page };
    const html = await res.text();

    const items: MangaItem[] = [];
    const seen = new Set<string>();
    const cardRe =
      /<a[^>]+href="https:\/\/weebcentral\.com\/series\/([A-Z0-9]+)\/([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;

    for (const m of html.matchAll(cardRe)) {
      const id = m[1];
      const slug = m[2];
      const inner = m[3];
      if (!id || seen.has(id)) continue;
      if (!inner.includes("<img") && !inner.includes("<picture")) continue;
      seen.add(id);

      const imgMatch =
        inner.match(/srcset="([^"\s]+)"/) ?? inner.match(/<img[^>]+src="([^"]+)"/);
      const altMatch = inner.match(/alt="([^"]+)"/);
      const title = decodeHtml(
        (altMatch ? altMatch[1].replace(/\s+cover$/i, "") : slug.replace(/-/g, " ")) ||
          `Series ${id}`
      );

      items.push({
        id,
        sourceId: "weebcentral",
        title,
        coverUrl: imgMatch ? decodeHtml(imgMatch[1]) : `https://temp.compsci88.com/cover/normal/${id}.webp`,
        coverHeaders: { Referer: `${BASE}/`, "User-Agent": UA },
        status: "unknown",
        tags: ["WeebCentral"],
        isWebtoon: false,
        webUrl: `${BASE}/series/${id}/${slug}`,
      });
    }

    return {
      items,
      hasNextPage: items.length >= 24,
      page: params.page,
    };
  } catch {
    return { items: [], hasNextPage: false, page: params.page };
  }
}

export function parseWeebCentralDetailsHtml(
  mangaId: string,
  html: string,
  chHtml?: string
): MangaDetails {
  let title = "Series";
  let description = "Available via WeebCentral.";
  let coverUrl = `https://temp.compsci88.com/cover/normal/${mangaId}.webp`;

  const ogTitle = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i);
  const ogDesc = html.match(/<meta[^>]+property="og:description"[^>]+content="([^"]+)"/i);
  const ogImg = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i);
  if (ogTitle) title = decodeHtml(ogTitle[1].replace(/\s*\|\s*Weeb Central.*$/i, ""));
  if (ogDesc) description = decodeHtml(ogDesc[1]);
  if (ogImg) coverUrl = decodeHtml(ogImg[1]);

  const chapters: Chapter[] = [];
  const chSource = chHtml ?? html;
  const chRe = /<a[^>]+href=["'](?:https?:\/\/[^"']*)?\/chapters\/([A-Z0-9]+)["'][^>]*>([\s\S]*?)<\/a>/g;
  const seen = new Set<string>();
  for (const m of chSource.matchAll(chRe)) {
    const chId = m[1];
    if (!chId || seen.has(chId)) continue;
    seen.add(chId);

    const inner = m[2];
    const titleMatch = inner.match(/<span[^>]*class=""[^>]*>([\s\S]*?)<\/span>/);
    const chTitle = decodeHtml(
      (titleMatch ? titleMatch[1] : inner).replace(/<[^>]+>/g, "").trim() || "Chapter"
    );
    const numMatch = chTitle.match(/(\d+(?:\.\d+)?)/);
    const num = numMatch ? parseFloat(numMatch[1]) : null;

    chapters.push({
      id: chId,
      mangaId,
      sourceId: "weebcentral",
      title: chTitle,
      chapterNumber: num !== null && !Number.isNaN(num) ? num : null,
      lang: "en",
      scanlator: "WeebCentral",
    });
  }

  return {
    id: mangaId,
    sourceId: "weebcentral",
    title,
    coverUrl,
    coverHeaders: { Referer: `${BASE}/`, "User-Agent": UA },
    description,
    webUrl: `${BASE}/series/${mangaId}`,
    chapters,
  };
}

export async function getWeebCentralDetails(mangaId: string): Promise<MangaDetails> {
  const [pageRes, chRes] = await Promise.all([
    fetchSource(`${BASE}/series/${encodeURIComponent(mangaId)}`, {
      headers: { "User-Agent": UA },
    }),
    fetchSource(`${BASE}/series/${encodeURIComponent(mangaId)}/full-chapter-list`, {
      headers: { "User-Agent": UA },
    }),
  ]);

  if (pageRes.status === 403 || chRes.status === 403) {
    throw new Error(
      "WeebCentral requested browser verification. Tap 'Open in WebView' to verify once."
    );
  }

  const pageHtml = pageRes.ok ? await pageRes.text() : "";
  const chHtml = chRes.ok ? await chRes.text() : "";
  return parseWeebCentralDetailsHtml(mangaId, pageHtml, chHtml);
}

export function getWeebCentralChapterUrl(chapterId: string): string {
  return `${BASE}/chapters/${encodeURIComponent(chapterId)}`;
}

export function parseWeebCentralPagesHtml(html: string): PageItem[] {
  const imgs = [...html.matchAll(/<img[^>]+src="([^"]+)"/g)]
    .map((m) => decodeHtml(m[1]))
    .filter((u) => u.startsWith("http") && !u.includes("/static/") && !u.includes("brand"));

  return imgs.map((imgUrl, index) => ({
    index,
    url: imgUrl,
    headers: pageHeaders,
  }));
}

export async function getWeebCentralPages(chapterId: string): Promise<PageItem[]> {
  const url = `${BASE}/chapters/${encodeURIComponent(chapterId)}/images?is_prev=False&current_page=1&reading_style=long_strip`;
  const res = await fetchSource(url, { headers: { "User-Agent": UA } });
  if (!res.ok) {
    throw new Error(
      res.status === 403
        ? "WeebCentral requested browser verification. Tap 'Open in WebView' to verify once."
        : `WeebCentral pages error (${res.status})`
    );
  }
  const html = await res.text();
  return parseWeebCentralPagesHtml(html);
}
