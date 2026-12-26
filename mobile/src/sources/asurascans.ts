import { fetchSource } from "./requests";
import type {
  BrowseResult,
  Chapter,
  MangaDetails,
  MangaItem,
  PageItem,
} from "../types";

const BASE = "https://asurascans.com";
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

export async function browseAsura(params: {
  mode: "popular" | "latest" | "search";
  query?: string;
  page: number;
}): Promise<BrowseResult> {
  if (params.page > 1 && params.mode !== "search") {
    return { items: [], hasNextPage: false, page: params.page };
  }

  let url = `${BASE}/comics?page=${params.page}`;
  if (params.mode === "search" && params.query?.trim()) {
    url = `${BASE}/comics?name=${encodeURIComponent(params.query.trim())}`;
  } else if (params.mode === "popular") {
    url = `${BASE}/comics?order=rating&page=${params.page}`;
  }

  try {
    const res = await fetchSource(url, { headers: { "User-Agent": UA } });
    if (!res.ok) return { items: [], hasNextPage: false, page: params.page };
    const html = await res.text();

    const items: MangaItem[] = [];
    const seen = new Set<string>();
    const cardRe =
      /<a[^>]+href="(\/comics\/([a-zA-Z0-9-]+))"[^>]*>([\s\S]*?)<\/a>/g;

    for (const m of html.matchAll(cardRe)) {
      const slug = m[2];
      const inner = m[3];
      if (!slug || seen.has(slug) || slug.includes("/")) continue;

      const imgMatch = inner.match(/<img[^>]+src="([^"]+)"/);
      if (!imgMatch) continue;
      seen.add(slug);

      const altMatch = inner.match(/alt="([^"]+)"/);
      const title = altMatch
        ? decodeHtml(altMatch[1])
        : slug
            .replace(/-[a-f0-9]{8}$/, "")
            .replace(/-/g, " ")
            .replace(/\b\w/g, (c) => c.toUpperCase());

      items.push({
        id: slug,
        sourceId: "asurascans",
        title,
        coverUrl: imgMatch[1].startsWith("http")
          ? imgMatch[1]
          : `${BASE}${imgMatch[1]}`,
        coverHeaders: { Referer: `${BASE}/`, "User-Agent": UA },
        status: "ongoing",
        tags: ["Manhwa", "Asura Scans"],
        isWebtoon: true,
        webUrl: `${BASE}/comics/${slug}`,
      });
    }

    return { items: items.slice(0, 30), hasNextPage: false, page: params.page };
  } catch {
    return { items: [], hasNextPage: false, page: params.page };
  }
}

export function parseAsuraDetailsHtml(slug: string, html: string): MangaDetails {
  const url = `${BASE}/comics/${encodeURIComponent(slug)}`;
  const ogTitle = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i);
  const ogDesc = html.match(/<meta[^>]+property="og:description"[^>]+content="([^"]+)"/i);
  const ogImg = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i);

  const escapedSlug = slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const chRe = new RegExp(
    `href="([^"]*\\/comics\\/${escapedSlug}\\/chapter\\/([^"?#]+))"`,
    "g"
  );

  const chapters: Chapter[] = [];
  const seen = new Set<string>();
  const addMatch = (chSlug: string) => {
    if (!chSlug || seen.has(chSlug)) return;
    seen.add(chSlug);
    const numMatch = chSlug.match(/(\d+(?:\.\d+)?)/);
    const num = numMatch ? parseFloat(numMatch[1]) : null;
    chapters.push({
      id: `${slug}::${chSlug}`,
      mangaId: slug,
      sourceId: "asurascans",
      title: num !== null ? `Chapter ${num}` : chSlug,
      chapterNumber: num,
      lang: "en",
      scanlator: "Asura Scans",
    });
  };
  for (const m of html.matchAll(chRe)) addMatch(m[2]);
  if (chapters.length === 0) {
    for (const m of html.matchAll(/href=["'][^"']*\/chapter\/([^"'?#]+)["']/g)) {
      addMatch(m[1]);
    }
  }

  return {
    id: slug,
    sourceId: "asurascans",
    title: ogTitle
      ? decodeHtml(ogTitle[1]).replace(/\s*[-|]\s*Asura Scans.*$/i, "")
      : slug,
    coverUrl: ogImg ? ogImg[1] : "",
    coverHeaders: { Referer: `${BASE}/`, "User-Agent": UA },
    status: "ongoing",
    tags: ["Manhwa", "Asura Scans"],
    isWebtoon: true,
    webUrl: url,
    description: ogDesc ? decodeHtml(ogDesc[1]) : "Asura Scans series.",
    chapters,
  };
}

export async function getAsuraDetails(slug: string): Promise<MangaDetails> {
  const url = `${BASE}/comics/${encodeURIComponent(slug)}`;
  const res = await fetchSource(url, {
    headers: { "User-Agent": UA, Referer: `${BASE}/` },
  });
  if (!res.ok) {
    throw new Error(
      res.status === 403
        ? "Asura Scans requested browser verification. Tap 'Open in WebView' to verify once."
        : `Asura Scans error (${res.status})`
    );
  }
  const html = await res.text();
  return parseAsuraDetailsHtml(slug, html);
}

export function getAsuraChapterUrl(chapterId: string): string {
  const [slug, chSlug] = chapterId.split("::");
  if (!slug || !chSlug) return BASE;
  return `${BASE}/comics/${encodeURIComponent(slug)}/chapter/${encodeURIComponent(chSlug)}`;
}

export function parseAsuraPagesHtml(html: string): PageItem[] {
  const urls = Array.from(
    html.matchAll(
      /(https:\/\/(?:cdn|gg)\.asura[^>\s"']+\.(?:webp|jpg|jpeg|png))/g
    )
  ).map((m) => m[1]);

  const unique = Array.from(new Set(urls)).filter(
    (u) => !u.includes("/covers/") && !u.includes("logo")
  );
  return unique.map((u, index) => ({
    index,
    url: u,
    headers: pageHeaders,
  }));
}

export async function getAsuraPages(chapterId: string): Promise<PageItem[]> {
  const [slug, chSlug] = chapterId.split("::");
  if (!slug || !chSlug) throw new Error("Invalid Asura chapter ID");
  const url = getAsuraChapterUrl(chapterId);

  const res = await fetchSource(url, {
    headers: { "User-Agent": UA, Referer: `${BASE}/` },
  });
  if (!res.ok) {
    throw new Error(
      res.status === 403
        ? "Asura Scans requested browser verification. Tap 'Open in WebView' to verify once."
        : `Asura chapter error (${res.status})`
    );
  }
  const html = await res.text();
  return parseAsuraPagesHtml(html);
}
