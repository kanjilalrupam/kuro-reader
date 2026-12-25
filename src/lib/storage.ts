"use client";

import { useCallback, useSyncExternalStore } from "react";
import type {
  CustomSourceManifest,
  HistoryEntry,
  LibraryCategory,
  LibraryEntry,
  MangaItem,
  ReaderSettings,
} from "./types";

const KEYS = {
  library: "kuro.library.v1",
  history: "kuro.history.v1",
  settings: "kuro.readerSettings.v1",
  enabledSources: "kuro.enabledSources.v1",
  customSources: "kuro.customSources.v1",
};

const STORAGE_EVENT = "kuro-storage-update";
const snapshotCache = new Map<string, { raw: string | null; parsed: unknown }>();

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  readingMode: "webtoon",
  fitMode: "width",
  webtoonWidth: 72,
  showPageNumber: true,
  preloadCount: 3,
};

export const DEFAULT_ENABLED_SOURCES = [
  "mangadex",
  "mangadex-manhwa",
  "mangadex-manhua",
  "mangadex-manga",
  "group-reset",
  "group-rizz",
  "group-reaper",
  "group-tcb",
  "group-lht",
  "webtoons",
  "suwayomi",
  "kuro-showcase",
];

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    const cached = snapshotCache.get(key);
    if (cached && cached.raw === raw) {
      return cached.parsed as T;
    }
    const parsed = raw ? (JSON.parse(raw) as T) : fallback;
    snapshotCache.set(key, { raw, parsed });
    return parsed;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  const raw = JSON.stringify(value);
  window.localStorage.setItem(key, raw);
  snapshotCache.set(key, { raw, parsed: value });
  window.dispatchEvent(new CustomEvent(STORAGE_EVENT, { detail: { key } }));
}

function subscribeHydration(): () => void {
  return () => {};
}

function useIsHydrated(): boolean {
  return useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false
  );
}

function useSyncedStorage<T>(key: string, fallback: T) {
  const hydrated = useIsHydrated();

  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const onUpdate = (e: Event) => {
        const custom = e as CustomEvent<{ key?: string }>;
        if (!custom.detail?.key || custom.detail.key === key) {
          onStoreChange();
        }
      };
      window.addEventListener(STORAGE_EVENT, onUpdate);
      window.addEventListener("storage", onUpdate);
      return () => {
        window.removeEventListener(STORAGE_EVENT, onUpdate);
        window.removeEventListener("storage", onUpdate);
      };
    },
    [key]
  );

  const value = useSyncExternalStore(
    subscribe,
    () => readJson<T>(key, fallback),
    () => fallback
  );

  const update = useCallback(
    (updater: T | ((prev: T) => T)) => {
      const current = readJson<T>(key, fallback);
      const next =
        typeof updater === "function"
          ? (updater as (prev: T) => T)(current)
          : updater;
      writeJson(key, next);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key]
  );

  return { value, update, hydrated };
}

export function mangaKey(sourceId: string, mangaId: string): string {
  return `${sourceId}:${mangaId}`;
}

export function useLibrary() {
  const { value: entries, update, hydrated } = useSyncedStorage<
    Record<string, LibraryEntry>
  >(KEYS.library, {});

  const addOrUpdateManga = useCallback(
    (manga: MangaItem, category: LibraryCategory = "Reading") => {
      update((prev) => {
        const key = mangaKey(manga.sourceId, manga.id);
        const existing = prev[key];
        return {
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
      });
    },
    [update]
  );

  const removeManga = useCallback(
    (sourceId: string, mangaId: string) => {
      update((prev) => {
        const next = { ...prev };
        delete next[mangaKey(sourceId, mangaId)];
        return next;
      });
    },
    [update]
  );

  const markChapterRead = useCallback(
    (
      sourceId: string,
      mangaId: string,
      chapterId: string,
      read: boolean,
      chapterTitle?: string
    ) => {
      update((prev) => {
        const key = mangaKey(sourceId, mangaId);
        const existing = prev[key];
        if (!existing) return prev;
        const set = new Set(existing.readChapterIds);
        if (read) set.add(chapterId);
        else set.delete(chapterId);
        return {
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
      });
    },
    [update]
  );

  return {
    entries,
    list: Object.values(entries).sort((a, b) => b.addedAt - a.addedAt),
    hydrated,
    addOrUpdateManga,
    removeManga,
    markChapterRead,
  };
}

export function useHistory() {
  const { value: items, update, hydrated } = useSyncedStorage<HistoryEntry[]>(
    KEYS.history,
    []
  );

  const recordProgress = useCallback(
    (entry: Omit<HistoryEntry, "id" | "updatedAt">) => {
      update((prev) => {
        const id = `${entry.sourceId}:${entry.mangaId}:${entry.chapterId}`;
        const filtered = prev.filter(
          (item) =>
            !(
              item.sourceId === entry.sourceId &&
              item.mangaId === entry.mangaId &&
              item.chapterId === entry.chapterId
            )
        );
        return [
          { ...entry, id, updatedAt: Date.now() },
          ...filtered,
        ].slice(0, 100);
      });
    },
    [update]
  );

  const clearHistory = useCallback(() => {
    update([]);
  }, [update]);

  const removeHistoryItem = useCallback(
    (id: string) => {
      update((prev) => prev.filter((item) => item.id !== id));
    },
    [update]
  );

  return { items, hydrated, recordProgress, clearHistory, removeHistoryItem };
}

export function useReaderSettings() {
  const { value: settings, update, hydrated } = useSyncedStorage<ReaderSettings>(
    KEYS.settings,
    DEFAULT_READER_SETTINGS
  );

  const updateSettings = useCallback(
    (patch: Partial<ReaderSettings>) => {
      update((prev) => ({ ...prev, ...patch }));
    },
    [update]
  );

  return { settings, hydrated, updateSettings };
}

export function useSourceConfig() {
  const {
    value: enabledIds,
    update: setEnabledIds,
    hydrated: enabledHydrated,
  } = useSyncedStorage<string[]>(KEYS.enabledSources, DEFAULT_ENABLED_SOURCES);

  const {
    value: customSources,
    update: setCustomSources,
    hydrated: customHydrated,
  } = useSyncedStorage<CustomSourceManifest[]>(KEYS.customSources, []);

  const toggleSource = useCallback(
    (sourceId: string) => {
      setEnabledIds((prev) =>
        prev.includes(sourceId)
          ? prev.filter((id) => id !== sourceId)
          : [...prev, sourceId]
      );
    },
    [setEnabledIds]
  );

  const addCustomSource = useCallback(
    (manifest: CustomSourceManifest) => {
      setCustomSources((prev) => [
        ...prev.filter((c) => c.id !== manifest.id),
        manifest,
      ]);
      setEnabledIds((prev) =>
        prev.includes(manifest.id) ? prev : [...prev, manifest.id]
      );
    },
    [setCustomSources, setEnabledIds]
  );

  const removeCustomSource = useCallback(
    (sourceId: string) => {
      setCustomSources((prev) => prev.filter((c) => c.id !== sourceId));
      setEnabledIds((prev) => prev.filter((id) => id !== sourceId));
    },
    [setCustomSources, setEnabledIds]
  );

  return {
    enabledIds,
    customSources,
    hydrated: enabledHydrated && customHydrated,
    toggleSource,
    addCustomSource,
    removeCustomSource,
  };
}

export function getCustomSourceHeaders(
  sourceId?: string
): Record<string, string> {
  const customSources = readJson<CustomSourceManifest[]>(KEYS.customSources, []);
  const headers: Record<string, string> = {};
  if (sourceId) {
    const match = customSources.find((c) => c.id === sourceId);
    if (match) {
      headers["x-custom-source"] = JSON.stringify(match);
    }
  }
  if (customSources.length > 0) {
    headers["x-custom-sources"] = JSON.stringify(customSources);
  }
  return headers;
}

export function exportBackupJson(): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      library: readJson(KEYS.library, {}),
      history: readJson(KEYS.history, []),
      settings: readJson(KEYS.settings, DEFAULT_READER_SETTINGS),
      enabledSources: readJson(KEYS.enabledSources, DEFAULT_ENABLED_SOURCES),
      customSources: readJson(KEYS.customSources, []),
    },
    null,
    2
  );
}

export function importBackupJson(raw: string): void {
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  if (parsed.library) writeJson(KEYS.library, parsed.library);
  if (parsed.history) writeJson(KEYS.history, parsed.history);
  if (parsed.settings) writeJson(KEYS.settings, parsed.settings);
  if (parsed.enabledSources) writeJson(KEYS.enabledSources, parsed.enabledSources);
  if (parsed.customSources) writeJson(KEYS.customSources, parsed.customSources);
}