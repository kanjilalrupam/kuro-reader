import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../lib/supabase";
import type { HistoryEntry, LibraryCategory, LibraryEntry, MangaItem } from "../types";

export async function pushLibraryEntry(
  userId: string,
  entry: LibraryEntry
): Promise<void> {
  const key = `${entry.manga.sourceId}:${entry.manga.id}`;
  await supabase.from("kuro_library").upsert(
    {
      user_id: userId,
      manga_key: key,
      source_id: entry.manga.sourceId,
      manga_id: entry.manga.id,
      category: entry.category,
      manga_json: entry.manga,
      read_chapter_ids: entry.readChapterIds,
      last_read_chapter_id: entry.lastReadChapterId ?? null,
      last_read_chapter_title: entry.lastReadChapterTitle ?? null,
      added_at: entry.addedAt,
      updated_at: entry.lastReadAt ?? Date.now(),
    },
    { onConflict: "user_id,manga_key" }
  );
}

export async function deleteLibraryEntry(
  userId: string,
  key: string
): Promise<void> {
  await supabase
    .from("kuro_library")
    .delete()
    .eq("user_id", userId)
    .eq("manga_key", key);
}

export async function pushHistoryEntry(
  userId: string,
  entry: HistoryEntry
): Promise<void> {
  await supabase.from("kuro_history").upsert(
    {
      user_id: userId,
      entry_id: entry.id,
      source_id: entry.sourceId,
      manga_id: entry.mangaId,
      manga_title: entry.mangaTitle,
      cover_url: entry.coverUrl,
      chapter_id: entry.chapterId,
      chapter_title: entry.chapterTitle,
      page: entry.page,
      total_pages: entry.totalPages,
      updated_at: entry.updatedAt,
    },
    { onConflict: "user_id,entry_id" }
  );
}

export async function clearCloudHistory(userId: string): Promise<void> {
  await supabase.from("kuro_history").delete().eq("user_id", userId);
}

export async function pullAndMergeCloudData(
  userId: string,
  libraryKey: string,
  historyKey: string
): Promise<void> {
  const [libRes, histRes, localLibRaw, localHistRaw] = await Promise.all([
    supabase.from("kuro_library").select("*").eq("user_id", userId),
    supabase
      .from("kuro_history")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(100),
    AsyncStorage.getItem(libraryKey),
    AsyncStorage.getItem(historyKey),
  ]);

  const localLib = localLibRaw
    ? (JSON.parse(localLibRaw) as Record<string, LibraryEntry>)
    : {};
  const mergedLib: Record<string, LibraryEntry> = { ...localLib };

  if (!libRes.error && Array.isArray(libRes.data)) {
    for (const row of libRes.data) {
      const k = row.manga_key as string;
      const cloudEntry: LibraryEntry = {
        manga: row.manga_json as MangaItem,
        category: row.category as LibraryCategory,
        addedAt: Number(row.added_at),
        readChapterIds: Array.isArray(row.read_chapter_ids)
          ? (row.read_chapter_ids as string[])
          : [],
        lastReadChapterId: (row.last_read_chapter_id as string | null) ?? undefined,
        lastReadChapterTitle:
          (row.last_read_chapter_title as string | null) ?? undefined,
        lastReadAt: Number(row.updated_at),
      };
      const existing = mergedLib[k];
      if (!existing) {
        mergedLib[k] = cloudEntry;
      } else {
        const unionRead = Array.from(
          new Set([...existing.readChapterIds, ...cloudEntry.readChapterIds])
        );
        const preferCloud =
          (cloudEntry.lastReadAt ?? 0) >= (existing.lastReadAt ?? 0);
        mergedLib[k] = {
          ...existing,
          category: preferCloud ? cloudEntry.category : existing.category,
          readChapterIds: unionRead,
          lastReadChapterId: preferCloud
            ? cloudEntry.lastReadChapterId
            : existing.lastReadChapterId,
          lastReadChapterTitle: preferCloud
            ? cloudEntry.lastReadChapterTitle
            : existing.lastReadChapterTitle,
          lastReadAt: Math.max(
            existing.lastReadAt ?? 0,
            cloudEntry.lastReadAt ?? 0
          ),
        };
      }
    }
    await AsyncStorage.setItem(libraryKey, JSON.stringify(mergedLib));
  }

  // Batch-push any local-only library entries up to cloud in 1 query
  const cloudLibKeys = new Set(
    (libRes.data ?? []).map((r) => r.manga_key as string)
  );
  const libBatch = Object.values(localLib)
    .filter((entry) => !cloudLibKeys.has(`${entry.manga.sourceId}:${entry.manga.id}`))
    .map((entry) => ({
      user_id: userId,
      manga_key: `${entry.manga.sourceId}:${entry.manga.id}`,
      source_id: entry.manga.sourceId,
      manga_id: entry.manga.id,
      category: entry.category,
      manga_json: entry.manga,
      read_chapter_ids: entry.readChapterIds,
      last_read_chapter_id: entry.lastReadChapterId ?? null,
      last_read_chapter_title: entry.lastReadChapterTitle ?? null,
      added_at: entry.addedAt,
      updated_at: entry.lastReadAt ?? Date.now(),
    }));
  if (libBatch.length > 0) {
    await supabase
      .from("kuro_library")
      .upsert(libBatch, { onConflict: "user_id,manga_key" });
  }

  const localHist = localHistRaw
    ? (JSON.parse(localHistRaw) as HistoryEntry[])
    : [];
  const histMap = new Map<string, HistoryEntry>();
  for (const item of localHist) {
    histMap.set(item.id, item);
  }
  if (!histRes.error && Array.isArray(histRes.data)) {
    for (const row of histRes.data) {
      const entry: HistoryEntry = {
        id: row.entry_id as string,
        sourceId: row.source_id as string,
        mangaId: row.manga_id as string,
        mangaTitle: row.manga_title as string,
        coverUrl: (row.cover_url as string) || "",
        chapterId: row.chapter_id as string,
        chapterTitle: row.chapter_title as string,
        page: Number(row.page),
        totalPages: Number(row.total_pages),
        updatedAt: Number(row.updated_at),
      };
      const existing = histMap.get(entry.id);
      if (!existing || entry.updatedAt >= existing.updatedAt) {
        histMap.set(entry.id, entry);
      }
    }
    const mergedHist = Array.from(histMap.values())
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 100);
    await AsyncStorage.setItem(historyKey, JSON.stringify(mergedHist));
  }
}