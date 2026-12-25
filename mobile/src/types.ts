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

export interface MangaDetails extends MangaItem {
  description: string;
  artist?: string;
  chapters: Chapter[];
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

export interface ReaderSettings {
  readingMode: ReadingMode;
  showPageNumber: boolean;
}