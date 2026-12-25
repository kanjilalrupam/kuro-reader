export type ReadingMode = "webtoon" | "single-ltr" | "single-rtl" | "double";
export type FitMode = "width" | "height" | "original";
export type LibraryCategory =
  | "Reading"
  | "Plan to Read"
  | "Completed"
  | "On Hold"
  | "Dropped";

export interface SourceInfo {
  id: string;
  name: string;
  lang: string;
  icon: string;
  description: string;
  supportsLatest: boolean;
  isNsfw?: boolean;
  isCustom?: boolean;
  baseUrl?: string;
}

export interface MangaItem {
  id: string;
  sourceId: string;
  title: string;
  coverUrl: string;
  author?: string;
  status?: "ongoing" | "completed" | "hiatus" | "cancelled" | "unknown";
  tags?: string[];
  isWebtoon?: boolean;
}

export interface Chapter {
  id: string;
  mangaId: string;
  sourceId: string;
  title: string;
  chapterNumber: number | null;
  volume?: string | null;
  lang: string;
  scanlator?: string;
  publishedAt?: string;
  pagesCount?: number;
}

export interface MangaDetails extends MangaItem {
  altTitles?: string[];
  description: string;
  artist?: string;
  year?: number | null;
  contentRating?: string;
  chapters: Chapter[];
}

export interface PageItem {
  index: number;
  url: string;
  referer?: string;
}

export interface BrowseResult {
  items: MangaItem[];
  hasNextPage: boolean;
  page: number;
}

export interface BrowseParams {
  mode: "popular" | "latest" | "search";
  query?: string;
  page?: number;
  lang?: string;
}

export interface LibraryEntry {
  manga: MangaItem;
  category: LibraryCategory;
  addedAt: number;
  readChapterIds: string[];
  lastReadChapterId?: string;
  lastReadChapterTitle?: string;
  lastReadAt?: number;
}

export interface HistoryEntry {
  id: string; // `${sourceId}:${mangaId}:${chapterId}`
  sourceId: string;
  mangaId: string;
  mangaTitle: string;
  coverUrl: string;
  chapterId: string;
  chapterTitle: string;
  page: number;
  totalPages: number;
  updatedAt: number;
}

export interface ReaderSettings {
  readingMode: ReadingMode;
  fitMode: FitMode;
  webtoonWidth: number; // percentage 40..100
  showPageNumber: boolean;
  preloadCount: number;
}

export interface CustomSourceManifest {
  id: string;
  name: string;
  lang: string;
  baseUrl: string;
  description?: string;
}
export interface ChapterVariant {
  id: string;
  mangaId: string;
  sourceId: string;
  sourceName: string;
  title: string;
  chapterNumber: number | null;
  lang: string;
  scanlator?: string;
  publishedAt?: string;
  pagesCount?: number;
}

export interface LinkedSourceMatch {
  sourceId: string;
  sourceName: string;
  mangaId: string;
  title: string;
  chapterCount: number;
}

export interface UnifiedChapterGroup {
  key: string;
  chapterNumber: number | null;
  label: string;
  variants: ChapterVariant[];
}

export interface UnifiedMangaResponse {
  primary: MangaDetails;
  linkedSources: LinkedSourceMatch[];
  groups: UnifiedChapterGroup[];
}