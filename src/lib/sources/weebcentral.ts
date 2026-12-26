import type {
  BrowseParams,
  BrowseResult,
  Chapter,
  MangaDetails,
  MangaItem,
  PageItem,
} from "../types";
import { proxyImageUrl, type MangaSource } from "./base";

const BASE = "https://weebcentral.com";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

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

export class WeebCentralSource implements MangaSource {
  info = {
    id: "weebcentral",
    name: "WeebCentral",
    lang: "EN",
    icon: "WC",
    supportsLatest: true,
    description: "Complete Manga, Manhwa, and Manhua catalog with fast chapters.",
  };

  async browse(params: BrowseParams): Promise<BrowseResult> {
    const sort =
      params.mode === "latest"
        ? "Latest+Updates"
        : params.mode === "search"
        ? "Best+Match"
        : "Popularity";
    const offset = ((params.page ?? 1) - 1) * 32;
    const q = params.query?.trim() ? encodeURIComponent(params.query.trim()) : "";
    const url = `${BASE}/search/data?text=${q}&sort=${sort}&order=Descending&official=Any&anime=Any&adult=Any&display_mode=Full+Display&offset=${offset}`;

    try {
      const res = await fetch(url, { headers: { "User-Agent": UA } });
      if (!res.ok) return { items: [], hasNextPage: false, page: params.page ?? 1 };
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
        const rawCover = imgMatch
          ? decodeHtml(imgMatch[1])
          : `https://temp.compsci88.com/cover/normal/${id}.webp`;

        items.push({
          id,
          sourceId: "weebcentral",
          title,
          coverUrl: proxyImageUrl(rawCover, `${BASE}/`),
          status: "unknown",
          tags: ["WeebCentral"],
          isWebtoon: false,
        });
      }

      return {
        items,
        hasNextPage: items.length >= 24,
        page: params.page ?? 1,
      };
    } catch {
      return { items: [], hasNextPage: false, page: params.page ?? 1 };
    }
  }

  async getMangaDetails(mangaId: string): Promise<MangaDetails> {
    const [pageRes, chRes] = await Promise.all([
      fetch(`${BASE}/series/${encodeURIComponent(mangaId)}`, {
        headers: { "User-Agent": UA },
      }),
      fetch(`${BASE}/series/${encodeURIComponent(mangaId)}/full-chapter-list`, {
        headers: { "User-Agent": UA },
      }),
    ]);

    let title = "Series";
    let description = "Available via WeebCentral.";
    let rawCover = `https://temp.compsci88.com/cover/normal/${mangaId}.webp`;

    if (pageRes.ok) {
      const html = await pageRes.text();
      const ogTitle = html.match(/<meta property="og:title" content="([^"]+)"/);
      const ogDesc = html.match(/<meta property="og:description" content="([^"]+)"/);
      const ogImg = html.match(/<meta property="og:image" content="([^"]+)"/);
      if (ogTitle) title = decodeHtml(ogTitle[1].replace(/\s*\|\s*Weeb Central.*$/i, ""));
      if (ogDesc) description = decodeHtml(ogDesc[1]);
      if (ogImg) rawCover = decodeHtml(ogImg[1]);
    }

    const chapters: Chapter[] = [];
    if (chRes.ok) {
      const chHtml = await chRes.text();
      const chRe = /<a[^>]+href="\/chapters\/([A-Z0-9]+)"[^>]*>([\s\S]*?)<\/a>/g;
      const seen = new Set<string>();
      for (const m of chHtml.matchAll(chRe)) {
        const chId = m[1];
        if (!chId || seen.has(chId)) continue;
        seen.add(chId);

        const inner = m[2];
        const titleMatch = inner.match(/<span[^>]*class=""[^>]*>([\s\S]*?)<\/span>/);
        const chTitle = decodeHtml(
          titleMatch ? titleMatch[1].replace(/<[^>]+>/g, "") : "Chapter"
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
    }

    return {
      id: mangaId,
      sourceId: "weebcentral",
      title,
      coverUrl: proxyImageUrl(rawCover, `${BASE}/`),
      description,
      chapters,
    };
  }

  async getChapterPages(chapterId: string): Promise<PageItem[]> {
    const url = `${BASE}/chapters/${encodeURIComponent(chapterId)}/images?is_prev=False&current_page=1&reading_style=long_strip`;
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (!res.ok) throw new Error(`WeebCentral pages error (${res.status})`);
    const html = await res.text();
    const imgs = [...html.matchAll(/<img[^>]+src="([^"]+)"/g)]
      .map((m) => decodeHtml(m[1]))
      .filter((u) => u.startsWith("http") && !u.includes("/static/") && !u.includes("brand"));

    return imgs.map((imgUrl, index) => ({
      index,
      url: proxyImageUrl(imgUrl, `${BASE}/`),
    }));
  }
}