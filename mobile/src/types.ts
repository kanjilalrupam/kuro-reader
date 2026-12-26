export type ReadingMode = "webtoon" | "single-rtl" | "single-ltr";
export type FormatFilter = "all" | "manhwa" | "manga" | "manhua";
export type LibraryCategory =
  | "Reading"
  | "Plan to Read"
  | "Completed"
  | "On Hold"
  | "Dropped";

export interface MangaItem {
  id: string;
  sourceId: string;
  title: string;
  coverUrl: string;
  coverHeaders?: Record<string, string>;
  author?: string;
  status?: "ongoing" | "completed" | "hiatus" | "cancelled" | "unknown";
  tags?: string[];
  isWebtoon?: boolean;
  webUrl?: string;
}

export interface Chapter {
  id: string;
  mangaId: string;
  sourceId: string;
  title: string;
  chapterNumber: number | null;
  lang: string;
  scanlator?: string;
  publishedAt?: string;
}

export interface SourceVariant {
  sourceId: string;
  sourceName: string;
  mangaId: string;
  chapters: Chapter[];
}

export interface MangaDetails extends MangaItem {
  description: string;
  artist?: string;
  chapters: Chapter[];
  sources?: SourceVariant[];
}

export interface PageItem {
  index: number;
  url: string;
  headers?: Record<string, string>;
}

export interface BrowseResult {
  items: MangaItem[];
  hasNextPage: boolean;
  page: number;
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
  id: string;
  sourceId: string;
  mangaId: string;
  mangaTitle: string;
  coverUrl: string;
  coverHeaders?: Record<string, string>;
  chapterId: string;
  chapterTitle: string;
  page: number;
  totalPages: number;
  updatedAt: number;
}

export type FitMode = "width" | "height" | "original";

export interface ReaderSettings {
  readingMode: ReadingMode;
  showPageNumber: boolean;
  fitMode?: FitMode;
  oledBlack?: boolean;
  keepScreenOn?: boolean;
  volumeKeys?: boolean;
  lockOrientation?: boolean;
  perSeriesMode?: Record<string, ReadingMode>;
}

export interface DownloadedChapter {
  key: string;
  sourceId: string;
  mangaId: string;
  mangaTitle: string;
  coverUrl: string;
  chapterId: string;
  chapterTitle: string;
  pages: PageItem[];
  sizeBytes: number;
  downloadedAt: number;
}