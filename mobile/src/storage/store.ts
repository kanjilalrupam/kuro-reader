import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";
import type {
  HistoryEntry,
  LibraryCategory,
  LibraryEntry,
  MangaItem,
  ReaderSettings,
} from "../types";

const KEYS = {
  library: "kuro.mobile.library.v1",
  history: "kuro.mobile.history.v1",
  settings: "kuro.mobile.settings.v1",
};

const DEFAULT_SETTINGS: ReaderSettings = {
  readingMode: "webtoon",
  showPageNumber: true,
};

type Listener = () => void;
const listeners = new Set<Listener>();
function notify() {
  listeners.forEach((fn) => fn());
}

export function mangaKey(sourceId: string, mangaId: string): string {
  return `${sourceId}:${mangaId}`;
}

export function useLibrary() {
  const [entries, setEntries] = useState<Record<string, LibraryEntry>>({});
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(KEYS.library);
      setEntries(raw ? (JSON.parse(raw) as Record<string, LibraryEntry>) : {});
    } catch {
      setEntries({});
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void reload();
    listeners.add(reload);
    return () => {
      listeners.delete(reload);
    };
  }, [reload]);

  const addOrUpdateManga = useCallback(
    async (manga: MangaItem, category: LibraryCategory = "Reading") => {
      const raw = await AsyncStorage.getItem(KEYS.library);
      const prev = raw ? (JSON.parse(raw) as Record<string, LibraryEntry>) : {};
      const key = mangaKey(manga.sourceId, manga.id);
      const existing = prev[key];
      const next: Record<string, LibraryEntry> = {
        ...prev,
        [key]: {
          manga,
          category,
          addedAt: existing?.addedAt ?? Date.now(),
          readChapterIds: existing?.readChapterIds ?? [],
          lastReadChapterId: existing?.lastReadChapterId,
          lastReadChapterTitle: existing?.lastReadChapterTitle,
          lastReadAt: existing?.lastReadAt,
        },
      };
      await AsyncStorage.setItem(KEYS.library, JSON.stringify(next));
      setEntries(next);
      notify();
    },
    []
  );

  const removeManga = useCallback(async (sourceId: string, mangaId: string) => {
    const raw = await AsyncStorage.getItem(KEYS.library);
    const prev = raw ? (JSON.parse(raw) as Record<string, LibraryEntry>) : {};
    const next = { ...prev };
    delete next[mangaKey(sourceId, mangaId)];
    await AsyncStorage.setItem(KEYS.library, JSON.stringify(next));
    setEntries(next);
    notify();
  }, []);

  const markChapterRead = useCallback(
    async (
      sourceId: string,
      mangaId: string,
      chapterId: string,
      read: boolean,
      chapterTitle?: string
    ) => {
      const raw = await AsyncStorage.getItem(KEYS.library);
      const prev = raw ? (JSON.parse(raw) as Record<string, LibraryEntry>) : {};
      const key = mangaKey(sourceId, mangaId);
      const existing = prev[key];
      if (!existing) return;
      const set = new Set(existing.readChapterIds);
      if (read) set.add(chapterId);
      else set.delete(chapterId);
      const next: Record<string, LibraryEntry> = {
        ...prev,
        [key]: {
          ...existing,
          readChapterIds: Array.from(set),
          lastReadChapterId: read ? chapterId : existing.lastReadChapterId,
          lastReadChapterTitle:
            read && chapterTitle ? chapterTitle : existing.lastReadChapterTitle,
          lastReadAt: read ? Date.now() : existing.lastReadAt,
        },
      };
      await AsyncStorage.setItem(KEYS.library, JSON.stringify(next));
      setEntries(next);
      notify();
    },
    []
  );

  return {
    entries,
    list: Object.values(entries).sort((a, b) => b.addedAt - a.addedAt),
    loaded,
    addOrUpdateManga,
    removeManga,
    markChapterRead,
  };
}

export function useHistory() {
  const [items, setItems] = useState<HistoryEntry[]>([]);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(KEYS.history);
      setItems(raw ? (JSON.parse(raw) as HistoryEntry[]) : []);
    } catch {
      setItems([]);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void reload();
    listeners.add(reload);
    return () => {
      listeners.delete(reload);
    };
  }, [reload]);

  const recordProgress = useCallback(
    async (entry: Omit<HistoryEntry, "id" | "updatedAt">) => {
      const raw = await AsyncStorage.getItem(KEYS.history);
      const prev = raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
      const id = `${entry.sourceId}:${entry.mangaId}:${entry.chapterId}`;
      const filtered = prev.filter(
        (h) =>
          !(
            h.sourceId === entry.sourceId &&
            h.mangaId === entry.mangaId &&
            h.chapterId === entry.chapterId
          )
      );
      const next = [{ ...entry, id, updatedAt: Date.now() }, ...filtered].slice(
        0,
        100
      );
      await AsyncStorage.setItem(KEYS.history, JSON.stringify(next));
      setItems(next);
      notify();
    },
    []
  );

  const clearHistory = useCallback(async () => {
    await AsyncStorage.setItem(KEYS.history, JSON.stringify([]));
    setItems([]);
    notify();
  }, []);

  return { items, loaded, recordProgress, clearHistory };
}

export function useReaderSettings() {
  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    AsyncStorage.getItem(KEYS.settings)
      .then((raw) => {
        if (raw) setSettings(JSON.parse(raw) as ReaderSettings);
      })
      .catch(() => {});
  }, []);

  const updateSettings = useCallback(async (patch: Partial<ReaderSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void AsyncStorage.setItem(KEYS.settings, JSON.stringify(next));
      return next;
    });
  }, []);

  return { settings, updateSettings };
}