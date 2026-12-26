import { fetchSource } from "./requests";
import type {
  BrowseResult,
  Chapter,
  MangaDetails,
  MangaItem,
  PageItem,
} from "../types";

const BASE = "https://en-thunderscans.com";
const UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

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

export async function browseThunderScans(params: {
  mode: "popular" | "latest" | "search";
  query?: string;
  page: number;
}): Promise<BrowseResult> {
  if (params.page > 1 && params.mode !== "search") {
    return { items: [], hasNextPage: false, page: params.page };
  }

  let url = `${BASE}/comics/?page=${params.page}`;
  if (params.mode === "search" && params.query?.trim()) {
    url = `${BASE}/?s=${encodeURIComponent(params.query.trim())}`;
  } else if (params.mode === "popular") {
    url = `${BASE}/comics/?order=popular&page=${params.page}`;
  }

  try {
    const res = await fetchSource(url, { headers: { "User-Agent": UA } });
    if (!res.ok) return { items: [], hasNextPage: false, page: params.page };
    const html = await res.text();

    const items: MangaItem[] = [];
    const seen = new Set<string>();
    const cardRe =
      /<a[^>]+href="(https:\/\/en-thunderscans\.com\/comics\/([^"/?#]+)\/?)"[^>]*>([\s\S]*?)<\/a>/g;

    for (const m of html.matchAll(cardRe)) {
      const slug = m[2];
      const inner = m[3];
      if (!slug || seen.has(slug)) continue;

      const imgMatch = inner.match(/<img[^>]+src="([^"]+)"/);
      if (!imgMatch) continue;
      seen.add(slug);

      const titleMatch =
        inner.match(/title="([^"]+)"/) ?? inner.match(/alt="([^"]+)"/);
      const title = titleMatch
        ? decodeHtml(titleMatch[1])
        : slug
            .replace(/-/g, " ")
            .replace(/\b\w/g, (c) => c.toUpperCase());

      items.push({
        id: slug,
        sourceId: "thunderscans",
        title,
        coverUrl: imgMatch[1],
        coverHeaders: { Referer: `${BASE}/`, "User-Agent": UA },
        status: "ongoing",
        tags: ["Manhwa", "Thunder Scans"],
        isWebtoon: true,
        webUrl: `${BASE}/comics/${slug}/`,
      });
    }

    return { items: items.slice(0, 30), hasNextPage: false, page: params.page };
  } catch {
    return { items: [], hasNextPage: false, page: params.page };
  }
}

export function parseThunderDetailsHtml(slug: string, html: string): MangaDetails {
  const url = `${BASE}/comics/${encodeURIComponent(slug)}/`;
  const ogTitle = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i);
  const ogDesc = html.match(/<meta[^>]+property="og:description"[^>]+content="([^"]+)"/i);
  const ogImg = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i);

  const chRe =
    /href=["'](?:https?:\/\/en-thunderscans\.com)?\/([^"'/?#]*chapter[^"'/?#]*)\/?["']/gi;
  const chapters: Chapter[] = [];
  const seen = new Set<string>();

  for (const m of html.matchAll(chRe)) {
    const chSlug = m[1];
    if (!chSlug || seen.has(chSlug)) continue;
    seen.add(chSlug);
    const numMatch = chSlug.match(/chapter[- ](\d+(?:[.-]\d+)?)/i);
    const num = numMatch ? parseFloat(numMatch[1].replace("-", ".")) : null;
    chapters.push({
      id: chSlug,
      mangaId: slug,
      sourceId: "thunderscans",
      title: num !== null ? `Chapter ${num}` : chSlug,
      chapterNumber: num,
      lang: "en",
      scanlator: "Thunder Scans",
    });
  }

  return {
    id: slug,
    sourceId: "thunderscans",
    title: ogTitle
      ? decodeHtml(ogTitle[1]).replace(/\s*[-|].*Thunder.*$/i, "")
      : slug,
    coverUrl: ogImg ? ogImg[1] : "",
    coverHeaders: { Referer: `${BASE}/`, "User-Agent": UA },
    status: "ongoing",
    tags: ["Manhwa", "Thunder Scans"],
    isWebtoon: true,
    webUrl: url,
    description: ogDesc ? decodeHtml(ogDesc[1]) : "Thunder Scans series.",
    chapters,
  };
}

export async function getThunderDetails(slug: string): Promise<MangaDetails> {
  const url = `${BASE}/comics/${encodeURIComponent(slug)}/`;
  const res = await fetchSource(url, {
    headers: { "User-Agent": UA, Referer: `${BASE}/` },
  });
  if (!res.ok) {
    throw new Error(
      res.status === 403
        ? "Thunder Scans requested browser verification. Tap 'Open in WebView' to verify once."
        : `Thunder Scans error (${res.status})`
    );
  }
  const html = await res.text();
  return parseThunderDetailsHtml(slug, html);
}

export function getThunderChapterUrl(chapterSlug: string): string {
  return `${BASE}/${encodeURIComponent(chapterSlug)}/`;
}

export function parseThunderPagesHtml(html: string): PageItem[] {
  const readerMatch =
    html.match(/id="readerarea"[\s\S]*?<\/div>/) ??
    html.match(/class="[^"]*rdminimal[^"]*"[\s\S]*?<\/div>/);
  const scope = readerMatch ? readerMatch[0] : html;

  const urls = Array.from(
    scope.matchAll(
      /(https:\/\/en-thunderscans\.com\/wp-content\/uploads\/[^"'\s>]+\.(?:webp|jpg|jpeg|png))/g
    )
  ).map((m) => m[1]);

  const unique = Array.from(new Set(urls)).filter(
    (u) => !u.includes("logo") && !u.includes("icon")
  );
  return unique.map((u, index) => ({
    index,
    url: u,
    headers: pageHeaders,
  }));
}

export async function getThunderPages(chapterSlug: string): Promise<PageItem[]> {
  const url = getThunderChapterUrl(chapterSlug);
  const res = await fetchSource(url, {
    headers: { "User-Agent": UA, Referer: `${BASE}/` },
  });
  if (!res.ok) {
    throw new Error(
      res.status === 403
        ? "Thunder Scans requested browser verification. Tap 'Open in WebView' to verify once."
        : `Thunder chapter error (${res.status})`
    );
  }
  const html = await res.text();
  return parseThunderPagesHtml(html);
}
