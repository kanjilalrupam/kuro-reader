import type {
  BrowseParams,
  BrowseResult,
  Chapter,
  MangaDetails,
  PageItem,
  SourceInfo,
} from "../types";
import type { MangaSource } from "./base";

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function makeCoverSvg(title: string, accent: string, badge: string): string {
  return svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" width="512" height="720" viewBox="0 0 512 720">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0f172a"/>
          <stop offset="100%" stop-color="#1e1b4b"/>
        </linearGradient>
      </defs>
      <rect width="512" height="720" fill="url(#bg)"/>
      <circle cx="400" cy="140" r="140" fill="${accent}" opacity="0.22"/>
      <circle cx="110" cy="580" r="180" fill="${accent}" opacity="0.14"/>
      <rect x="32" y="32" width="120" height="34" rx="17" fill="${accent}"/>
      <text x="92" y="54" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="700" fill="#ffffff">${badge}</text>
      <rect x="36" y="470" width="440" height="200" rx="16" fill="#020617" opacity="0.72"/>
      <text x="56" y="535" font-family="system-ui, sans-serif" font-size="30" font-weight="800" fill="#f8fafc">${title}</text>
      <text x="56" y="580" font-family="system-ui, sans-serif" font-size="16" fill="#94a3b8">Kuro Showcase Edition</text>
      <text x="56" y="635" font-family="system-ui, sans-serif" font-size="13" fill="${accent}">BUILT-IN SAMPLE SOURCE</text>
    </svg>
  `);
}

function makePanelSvg(
  title: string,
  chapterLabel: string,
  pageNum: number,
  totalPages: number,
  accent: string,
  isWebtoon: boolean
): string {
  const height = isWebtoon ? 1200 : 1120;
  return svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" width="800" height="${height}" viewBox="0 0 800 ${height}">
      <rect width="800" height="${height}" fill="#09090b"/>
      <rect x="28" y="28" width="744" height="${height - 56}" rx="12" fill="#18181b" stroke="#27272a" stroke-width="3"/>
      <rect x="48" y="52" width="704" height="320" rx="8" fill="#0f172a" stroke="${accent}" stroke-width="2"/>
      <text x="400" y="195" text-anchor="middle" font-family="system-ui, sans-serif" font-size="34" font-weight="800" fill="#f8fafc">${title}</text>
      <text x="400" y="245" text-anchor="middle" font-family="system-ui, sans-serif" font-size="20" fill="${accent}">${chapterLabel} • Page ${pageNum} of ${totalPages}</text>
      <rect x="48" y="396" width="340" height="340" rx="8" fill="#1e1b4b"/>
      <rect x="412" y="396" width="340" height="340" rx="8" fill="#172554"/>
      <ellipse cx="218" cy="540" rx="120" ry="60" fill="#ffffff"/>
      <text x="218" y="535" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="700" fill="#09090b">Tap / Click edges</text>
      <text x="218" y="558" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" fill="#3f3f46">or use Arrow keys</text>
      <ellipse cx="582" cy="540" rx="125" ry="60" fill="#ffffff"/>
      <text x="582" y="535" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="700" fill="#09090b">${isWebtoon ? "Webtoon Long Strip" : "Manga Page Mode"}</text>
      <text x="582" y="558" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" fill="#3f3f46">Switch modes in HUD</text>
      <rect x="48" y="760" width="704" height="${height - 820}" rx="8" fill="#111827"/>
      <text x="400" y="${height - 130}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="22" font-weight="700" fill="#e4e4e7">Panel ${pageNum} — Seamless Reader Canvas</text>
    </svg>
  `);
}

interface ShowcaseRecord {
  details: Omit<MangaDetails, "chapters">;
  accent: string;
  chapters: Chapter[];
}

const SHOWCASE_DATA: ShowcaseRecord[] = [
  {
    accent: "#6366f1",
    details: {
      id: "solo-chronicles",
      sourceId: "kuro-showcase",
      title: "Solo Chronicles of the Rift",
      altTitles: ["나 혼자 균열 연대기", "Rift Walker"],
      coverUrl: makeCoverSvg("Solo Chronicles", "#6366f1", "MANHWA"),
      author: "Min-Jun Park",
      artist: "Studio K",
      status: "ongoing",
      tags: ["Action", "Fantasy", "Manhwa", "Long Strip", "Dungeon"],
      isWebtoon: true,
      year: 2025,
      contentRating: "safe",
      description:
        "When dimensional rifts fracture Seoul, an E-rank courier awakens a hidden system that lets him rewrite dungeon rules. Built-in vertical webtoon sample.",
    },
    chapters: [
      {
        id: "solo-chronicles-ch-3",
        mangaId: "solo-chronicles",
        sourceId: "kuro-showcase",
        title: "Ch. 3 - The Obsidian Gate",
        chapterNumber: 3,
        lang: "en",
        scanlator: "Kuro Scans",
        publishedAt: "2026-12-20T10:00:00Z",
        pagesCount: 5,
      },
      {
        id: "solo-chronicles-ch-2",
        mangaId: "solo-chronicles",
        sourceId: "kuro-showcase",
        title: "Ch. 2 - Awakening Protocol",
        chapterNumber: 2,
        lang: "en",
        scanlator: "Kuro Scans",
        publishedAt: "2026-12-15T10:00:00Z",
        pagesCount: 5,
      },
      {
        id: "solo-chronicles-ch-1",
        mangaId: "solo-chronicles",
        sourceId: "kuro-showcase",
        title: "Ch. 1 - Zero Rank",
        chapterNumber: 1,
        lang: "en",
        scanlator: "Kuro Scans",
        publishedAt: "2026-12-10T10:00:00Z",
        pagesCount: 5,
      },
    ],
  },
  {
    accent: "#ec4899",
    details: {
      id: "blade-of-kyoto",
      sourceId: "kuro-showcase",
      title: "Blade of Kyoto: Midnight",
      altTitles: ["京都の刃", "Kyoto Midnight"],
      coverUrl: makeCoverSvg("Blade of Kyoto", "#ec4899", "MANGA"),
      author: "Ren Takahashi",
      artist: "Ren Takahashi",
      status: "completed",
      tags: ["Samurai", "Historical", "Drama", "Seinen"],
      isWebtoon: false,
      year: 2024,
      contentRating: "safe",
      description:
        "A wandering swordsmith in Meiji-era Kyoto forges blades that absorb the memories of their wielders. Built-in right-to-left manga sample.",
    },
    chapters: [
      {
        id: "blade-of-kyoto-ch-2",
        mangaId: "blade-of-kyoto",
        sourceId: "kuro-showcase",
        title: "Ch. 2 - Crimson Steel",
        chapterNumber: 2,
        lang: "en",
        scanlator: "Kuro Scans",
        publishedAt: "2026-12-18T10:00:00Z",
        pagesCount: 6,
      },
      {
        id: "blade-of-kyoto-ch-1",
        mangaId: "blade-of-kyoto",
        sourceId: "kuro-showcase",
        title: "Ch. 1 - The First Forge",
        chapterNumber: 1,
        lang: "en",
        scanlator: "Kuro Scans",
        publishedAt: "2026-12-08T10:00:00Z",
        pagesCount: 6,
      },
    ],
  },
];

export class KuroShowcaseSource implements MangaSource {
  info: SourceInfo = {
    id: "kuro-showcase",
    name: "Kuro Showcase",
    lang: "EN",
    icon: "KS",
    description:
      "Built-in offline-ready sample Manga & Manhwa source for instant reader testing.",
    supportsLatest: true,
  };

  async browse(params: BrowseParams): Promise<BrowseResult> {
    let items = SHOWCASE_DATA.map((d) => d.details);
    if (params.mode === "search" && params.query?.trim()) {
      const q = params.query.trim().toLowerCase();
      items = items.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.tags?.some((t) => t.toLowerCase().includes(q))
      );
    }
    return {
      items,
      hasNextPage: false,
      page: 1,
    };
  }

  async getMangaDetails(mangaId: string): Promise<MangaDetails> {
    const found = SHOWCASE_DATA.find((d) => d.details.id === mangaId);
    if (!found) {
      throw new Error("Showcase manga not found");
    }
    return {
      ...found.details,
      chapters: found.chapters,
    };
  }

  async getChapterPages(chapterId: string): Promise<PageItem[]> {
    for (const record of SHOWCASE_DATA) {
      const ch = record.chapters.find((c) => c.id === chapterId);
      if (ch) {
        const count = ch.pagesCount ?? 5;
        return Array.from({ length: count }, (_, i) => ({
          index: i,
          url: makePanelSvg(
            record.details.title,
            ch.title,
            i + 1,
            count,
            record.accent,
            Boolean(record.details.isWebtoon)
          ),
        }));
      }
    }
    throw new Error("Showcase chapter not found");
  }
}