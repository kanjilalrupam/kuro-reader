import type {
  BrowseParams,
  BrowseResult,
  CustomSourceManifest,
  MangaDetails,
  PageItem,
  SourceInfo,
} from "../types";
import { type MangaSource, proxyImageUrl } from "./base";

export class CustomRestSource implements MangaSource {
  info: SourceInfo;
  private baseUrl: string;

  constructor(manifest: CustomSourceManifest) {
    this.baseUrl = manifest.baseUrl.replace(/\/+$/, "");
    this.info = {
      id: manifest.id,
      name: manifest.name,
      lang: manifest.lang || "Multi",
      icon: manifest.name.slice(0, 2).toUpperCase(),
      description:
        manifest.description || `Custom source endpoint (${this.baseUrl})`,
      supportsLatest: true,
      isCustom: true,
      baseUrl: this.baseUrl,
    };
  }

  async browse(params: BrowseParams): Promise<BrowseResult> {
    const url = new URL(`${this.baseUrl}/browse`);
    url.searchParams.set("mode", params.mode);
    if (params.query) url.searchParams.set("q", params.query);
    url.searchParams.set("page", String(params.page ?? 1));

    const res = await fetch(url.toString(), { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`Custom source browse failed (${res.status})`);
    }
    const data = (await res.json()) as BrowseResult;
    return {
      ...data,
      items: (data.items ?? []).map((item) => ({
        ...item,
        sourceId: this.info.id,
        coverUrl: proxyImageUrl(item.coverUrl, this.baseUrl),
      })),
    };
  }

  async getMangaDetails(mangaId: string): Promise<MangaDetails> {
    const res = await fetch(
      `${this.baseUrl}/manga/${encodeURIComponent(mangaId)}`,
      { cache: "no-store" }
    );
    if (!res.ok) {
      throw new Error(`Custom source details failed (${res.status})`);
    }
    const data = (await res.json()) as MangaDetails;
    return {
      ...data,
      sourceId: this.info.id,
      coverUrl: proxyImageUrl(data.coverUrl, this.baseUrl),
      chapters: (data.chapters ?? []).map((ch) => ({
        ...ch,
        sourceId: this.info.id,
      })),
    };
  }

  async getChapterPages(chapterId: string): Promise<PageItem[]> {
    const res = await fetch(
      `${this.baseUrl}/chapter/${encodeURIComponent(chapterId)}`,
      { cache: "no-store" }
    );
    if (!res.ok) {
      throw new Error(`Custom source pages failed (${res.status})`);
    }
    const pages = (await res.json()) as PageItem[];
    return pages.map((p, idx) => ({
      index: p.index ?? idx,
      url: proxyImageUrl(p.url, p.referer ?? this.baseUrl),
      referer: p.referer ?? this.baseUrl,
    }));
  }
}