import type {
  BrowseParams,
  BrowseResult,
  MangaDetails,
  PageItem,
  SourceInfo,
} from "../types";

export interface MangaSource {
  info: SourceInfo;
  browse(params: BrowseParams): Promise<BrowseResult>;
  getMangaDetails(mangaId: string, lang?: string): Promise<MangaDetails>;
  getChapterPages(chapterId: string): Promise<PageItem[]>;
}

export function proxyImageUrl(url: string, referer?: string): string {
  if (!url) return "";
  if (url.startsWith("data:") || url.startsWith("/")) return url;
  const params = new URLSearchParams({ url });
  if (referer) {
    params.set("referer", referer);
  }
  return `/api/proxy/image?${params.toString()}`;
}

export function normalizeStatus(
  status?: string | null
): "ongoing" | "completed" | "hiatus" | "cancelled" | "unknown" {
  switch (status?.toLowerCase()) {
    case "ongoing":
      return "ongoing";
    case "completed":
      return "completed";
    case "hiatus":
      return "hiatus";
    case "cancelled":
    case "canceled":
      return "cancelled";
    default:
      return "unknown";
  }
}