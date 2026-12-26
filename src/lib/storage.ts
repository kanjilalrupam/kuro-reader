"use client";

import type { Session, User } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { fetchAniListInfo, fetchAniListUserMangaList, updateAniListProgress } from "./anilist";
import { fetchAniListCoversByIds, parseTrackingCsv } from "./csv-import";
import { supabase } from "./supabase";
import {
  clearCloudHistory,
  deleteLibraryEntry,
  pullAndMergeCloudData,
  pushHistoryEntry,
  pushLibraryEntry,
} from "./sync";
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
  theme: "kuro.theme.v1",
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
  "weebcentral",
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
      let savedEntry: LibraryEntry | null = null;
      update((prev) => {
        const key = mangaKey(manga.sourceId, manga.id);
        const existing = prev[key];
        savedEntry = {
          manga,
          category,
          addedAt: existing?.addedAt ?? Date.now(),
          readChapterIds: existing?.readChapterIds ?? [],
          lastReadChapterId: existing?.lastReadChapterId,
          lastReadChapterTitle: existing?.lastReadChapterTitle,
          lastReadAt: existing?.lastReadAt ?? Date.now(),
        };
        return { ...prev, [key]: savedEntry };
      });
      void supabase.auth.getUser().then(({ data }) => {
        if (data.user && savedEntry) {
          void pushLibraryEntry(data.user.id, savedEntry);
        }
      });
    },
    [update]
  );

  const removeManga = useCallback(
    (sourceId: string, mangaId: string) => {
      const key = mangaKey(sourceId, mangaId);
      update((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      void supabase.auth.getUser().then(({ data }) => {
        if (data.user) {
          void deleteLibraryEntry(data.user.id, key);
        }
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
      let updatedEntry: LibraryEntry | null = null;
      update((prev) => {
        const key = mangaKey(sourceId, mangaId);
        const existing = prev[key];
        if (!existing) return prev;
        const set = new Set(existing.readChapterIds);
        if (read) set.add(chapterId);
        else set.delete(chapterId);
        updatedEntry = {
          ...existing,
          readChapterIds: Array.from(set),
          lastReadChapterId: read ? chapterId : existing.lastReadChapterId,
          lastReadChapterTitle:
            read && chapterTitle ? chapterTitle : existing.lastReadChapterTitle,
          lastReadAt: read ? Date.now() : existing.lastReadAt,
        };
        return { ...prev, [key]: updatedEntry };
      });
      void supabase.auth.getUser().then(({ data }) => {
        if (data.user && updatedEntry) {
          void pushLibraryEntry(data.user.id, updatedEntry);
        }
      });
    },
    [update]
  );

  return {
    entries,
    list: useMemo(() => Object.values(entries).sort((a, b) => b.addedAt - a.addedAt), [entries]),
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
      const id = `${entry.sourceId}:${entry.mangaId}:${entry.chapterId}`;
      const fullEntry: HistoryEntry = {
        ...entry,
        id,
        updatedAt: Date.now(),
      };
      update((prev) => {
        const filtered = prev.filter(
          (item) =>
            !(
              item.sourceId === entry.sourceId &&
              item.mangaId === entry.mangaId &&
              item.chapterId === entry.chapterId
            )
        );
        return [fullEntry, ...filtered].slice(0, 100);
      });
      void supabase.auth.getUser().then(({ data }) => {
        if (data.user) {
          void pushHistoryEntry(data.user.id, fullEntry);
        }
      });
    },
    [update]
  );

  const clearHistory = useCallback(() => {
    update([]);
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        void clearCloudHistory(data.user.id);
      }
    });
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
export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const ensureProfile = useCallback(async (u: User) => {
    const { data } = await supabase
      .from("kuro_profiles")
      .select("username")
      .eq("user_id", u.id)
      .maybeSingle();

    if (data?.username) {
      setUsername(data.username as string);
      return;
    }

    const metaName =
      (u.user_metadata?.username as string | undefined) ||
      (u.user_metadata?.full_name as string | undefined) ||
      u.email?.split("@")[0] ||
      "reader";
    const sanitized = metaName
      .replace(/[^a-zA-Z0-9_]/g, "_")
      .slice(0, 16) || "reader";
    const candidate = sanitized.length >= 3 ? sanitized : `user_${u.id.slice(0, 6)}`;

    const { error } = await supabase.from("kuro_profiles").upsert(
      {
        user_id: u.id,
        username: candidate,
        avatar_url: (u.user_metadata?.avatar_url as string | undefined) ?? null,
        updated_at: Date.now(),
      },
      { onConflict: "user_id" }
    );
    if (!error) {
      setUsername(candidate);
    } else {
      const fallback = `${candidate.slice(0, 12)}_${u.id.slice(0, 4)}`;
      await supabase.from("kuro_profiles").upsert(
        { user_id: u.id, username: fallback, updated_at: Date.now() },
        { onConflict: "user_id" }
      );
      setUsername(fallback);
    }
  }, []);

  const syncNow = useCallback(async (userId: string) => {
    setSyncing(true);
    try {
      const localLib = readJson<Record<string, LibraryEntry>>(KEYS.library, {});
      const localHist = readJson<HistoryEntry[]>(KEYS.history, []);
      const merged = await pullAndMergeCloudData(userId, localLib, localHist);
      writeJson(KEYS.library, merged.library);
      writeJson(KEYS.history, merged.history);
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session ?? null);
        setUser(data.session?.user ?? null);
        setLoading(false);
        if (data.session?.user) {
          void ensureProfile(data.session.user);
          void syncNow(data.session.user.id);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        void ensureProfile(nextSession.user);
        void syncNow(nextSession.user.id);
      } else {
        setUsername(null);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [syncNow, ensureProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw error;
  }, []);

  const signUp = useCallback(
    async (email: string, password: string, desiredUsername: string) => {
      const cleanName = desiredUsername.trim();
      const { data: taken } = await supabase
        .from("kuro_profiles")
        .select("user_id")
        .ilike("username", cleanName)
        .maybeSingle();
      if (taken) {
        throw new Error("That username is already taken.");
      }

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { username: cleanName },
        },
      });
      if (error) throw error;
      if (data.user && (!data.user.identities || data.user.identities.length === 0)) {
        throw new Error("An account with this email already exists. Sign in or use Continue with Google.");
      }
      if (data.user && data.session) {
        await supabase.from("kuro_profiles").upsert(
          { user_id: data.user.id, username: cleanName, updated_at: Date.now() },
          { onConflict: "user_id" }
        );
        setUsername(cleanName);
      }
    },
    []
  );

  const signInWithGoogle = useCallback(async () => {
    const redirectTo =
      typeof window !== "undefined"
        ? `${window.location.origin}/login`
        : undefined;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });
    if (error) throw error;
  }, []);

  const updateUsername = useCallback(
    async (nextName: string) => {
      if (!user) return;
      const clean = nextName.trim();
      const { error } = await supabase
        .from("kuro_profiles")
        .upsert(
          { user_id: user.id, username: clean, updated_at: Date.now() },
          { onConflict: "user_id" }
        );
      if (error) {
        if (error.code === "23505") {
          throw new Error("That username is already taken.");
        }
        throw error;
      }
      setUsername(clean);
    },
    [user]
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setUsername(null);
  }, []);

  return {
    session,
    user,
    username,
    loading,
    syncing,
    signIn,
    signUp,
    signInWithGoogle,
    updateUsername,
    signOut,
    syncNow: () => (user ? syncNow(user.id) : Promise.resolve()),
  };
}
export type ThemeMode = "dark" | "light";

export function useTheme() {
  const { value: theme, update } = useSyncedStorage<ThemeMode>(
    KEYS.theme,
    "dark"
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.classList.remove("dark", "light");
    root.classList.add(theme);
    root.setAttribute("data-theme", theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    update((prev) => (prev === "dark" ? "light" : "dark"));
  }, [update]);

  return { theme, toggleTheme };
}
export interface AniListSession {
  token: string;
  name: string;
  avatar?: string;
}

const ANILIST_STORAGE_KEY = "kuro.anilist.v1";

function mapAniStatusToCategory(status: string): LibraryCategory {
  if (status === "COMPLETED") return "Completed";
  if (status === "PLANNING") return "Plan to Read";
  if (status === "PAUSED") return "On Hold";
  if (status === "DROPPED") return "Dropped";
  return "Reading";
}

function normAniTitle(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export async function importAniListCollectionAndHistory(token: string): Promise<number> {
  if (typeof window === "undefined" || !token) return 0;
  const entriesList = await fetchAniListUserMangaList(token, true);
  if (entriesList.length === 0) return 0;

  const rawLib = window.localStorage.getItem(KEYS.library);
  const libMap: Record<string, LibraryEntry> = rawLib ? (JSON.parse(rawLib) as Record<string, LibraryEntry>) : {};
  const existingByTitle = new Map<string, string>();
  for (const [k, v] of Object.entries(libMap)) {
    existingByTitle.set(normAniTitle(v.manga.title), k);
  }

  const rawHist = window.localStorage.getItem(KEYS.history);
  const histList: HistoryEntry[] = rawHist ? (JSON.parse(rawHist) as HistoryEntry[]) : [];
  const histByTitle = new Map<string, number>();
  histList.forEach((h, idx) => histByTitle.set(normAniTitle(h.mangaTitle), idx));

  const { data: authData } = await supabase.auth.getUser();
  const uid = authData.user?.id ?? null;

  for (const a of entriesList) {
    const nt = normAniTitle(a.title);
    const cat = mapAniStatusToCategory(a.status);
    const chLabel = a.progress > 0 ? `Ch. ${a.progress}` : undefined;
    const ts = a.updatedAt || Date.now();

    const existingKey = existingByTitle.get(nt) ?? `anilist:${a.mediaId}`;
    const prevLib = libMap[existingKey];
    const nextLib: LibraryEntry = prevLib
      ? {
          ...prevLib,
          category: cat,
          lastReadChapterTitle: chLabel ?? prevLib.lastReadChapterTitle,
          lastReadAt: Math.max(prevLib.lastReadAt ?? 0, ts),
        }
      : {
          manga: {
            id: String(a.mediaId),
            sourceId: "anilist",
            title: a.title,
            coverUrl: a.coverUrl,
          },
          category: cat,
          addedAt: ts,
          readChapterIds: [],
          lastReadChapterTitle: chLabel,
          lastReadAt: ts,
        };
    libMap[existingKey] = nextLib;
    if (uid) void pushLibraryEntry(uid, nextLib);

    if (a.progress > 0 && histByTitle.get(nt) === undefined) {
      const hEntry: HistoryEntry = {
        id: `anilist:${a.mediaId}`,
        sourceId: "anilist",
        mangaId: String(a.mediaId),
        mangaTitle: a.title,
        coverUrl: a.coverUrl,
        chapterId: `ch-${a.progress}`,
        chapterTitle: `Ch. ${a.progress}`,
        page: a.progress,
        totalPages: a.totalChapters && a.totalChapters >= a.progress ? a.totalChapters : a.progress,
        updatedAt: ts,
      };
      histList.push(hEntry);
      histByTitle.set(nt, histList.length - 1);
      if (uid) void pushHistoryEntry(uid, hEntry);
    }
  }

  histList.sort((a, b) => b.updatedAt - a.updatedAt);
  window.localStorage.setItem(KEYS.library, JSON.stringify(libMap));
  window.localStorage.setItem(KEYS.history, JSON.stringify(histList.slice(0, 120)));
  window.dispatchEvent(new Event("kuro-storage-change"));
  return entriesList.length;
}

export function useAniListAuth() {
  const { value: aniListSession, update } = useSyncedStorage<AniListSession | null>(
    ANILIST_STORAGE_KEY,
    null
  );
  const [importing, setImporting] = useState(false);

  const saveAniListSession = useCallback(
    (next: AniListSession) => {
      update(next);
      void importAniListCollectionAndHistory(next.token);
    },
    [update]
  );

  const importAniListNow = useCallback(async () => {
    if (!aniListSession?.token) return 0;
    setImporting(true);
    try {
      return await importAniListCollectionAndHistory(aniListSession.token);
    } finally {
      setImporting(false);
    }
  }, [aniListSession?.token]);

  const disconnectAniList = useCallback(() => {
    update(null);
  }, [update]);

  return { aniListSession, importing, saveAniListSession, importAniListNow, disconnectAniList };
}
export async function importCsvTrackingData(
  csvText: string,
  aniListToken?: string | null,
  onProgress?: (done: number, total: number) => void
): Promise<{ imported: number; aniListSynced: number }> {
  if (typeof window === "undefined") return { imported: 0, aniListSynced: 0 };
  const rows = parseTrackingCsv(csvText);
  if (rows.length === 0) return { imported: 0, aniListSynced: 0 };

  const ids = rows.map((r) => r.aniListId).filter((id): id is number => Boolean(id));
  const coverMap = await fetchAniListCoversByIds(ids);

  const rawLib = window.localStorage.getItem(KEYS.library);
  const libMap: Record<string, LibraryEntry> = rawLib ? (JSON.parse(rawLib) as Record<string, LibraryEntry>) : {};
  const existingByTitle = new Map<string, string>();
  for (const [k, v] of Object.entries(libMap)) {
    existingByTitle.set(normAniTitle(v.manga.title), k);
  }

  const rawHist = window.localStorage.getItem(KEYS.history);
  const histList: HistoryEntry[] = rawHist ? (JSON.parse(rawHist) as HistoryEntry[]) : [];
  const histByTitle = new Map<string, number>();
  histList.forEach((h, idx) => histByTitle.set(normAniTitle(h.mangaTitle), idx));

  const { data: authData } = await supabase.auth.getUser();
  const uid = authData.user?.id ?? null;

  let aniListSynced = 0;
  const now = Date.now();

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    let alId = r.aniListId;
    let meta = alId ? coverMap.get(alId) : undefined;
    if (!meta && !alId) {
      const info = await fetchAniListInfo(r.title);
      if (info) {
        alId = info.id;
        meta = { title: info.title, coverUrl: info.coverUrl, siteUrl: info.siteUrl };
      }
    }

    const finalTitle = meta?.title || r.title;
    const finalCover = meta?.coverUrl || "";
    const nt = normAniTitle(finalTitle);
    const chLabel = r.chapter > 0 ? `Ch. ${r.chapter}` : undefined;
    const ts = now - i * 1000;

    const existingKey = existingByTitle.get(nt) ?? (alId ? `anilist:${alId}` : `csv:${nt}`);
    const prevLib = libMap[existingKey];
    const nextLib: LibraryEntry = prevLib
      ? {
          ...prevLib,
          category: r.category,
          lastReadChapterTitle: chLabel ?? prevLib.lastReadChapterTitle,
          lastReadAt: Math.max(prevLib.lastReadAt ?? 0, ts),
        }
      : {
          manga: {
            id: alId ? String(alId) : nt,
            sourceId: alId ? "anilist" : "mangadex",
            title: finalTitle,
            coverUrl: finalCover,
          },
          category: r.category,
          addedAt: ts,
          readChapterIds: [],
          lastReadChapterTitle: chLabel,
          lastReadAt: ts,
        };
    libMap[existingKey] = nextLib;
    if (uid) void pushLibraryEntry(uid, nextLib);

    if (r.chapter > 0) {
      const hIdx = histByTitle.get(nt);
      const hEntry: HistoryEntry = {
        id: alId ? `anilist:${alId}` : `csv:${nt}`,
        sourceId: alId ? "anilist" : "mangadex",
        mangaId: alId ? String(alId) : nt,
        mangaTitle: finalTitle,
        coverUrl: finalCover,
        chapterId: `ch-${r.chapter}`,
        chapterTitle: `Ch. ${r.chapter}`,
        page: r.chapter,
        totalPages: r.chapter,
        updatedAt: ts,
      };
      if (hIdx === undefined) {
        histList.push(hEntry);
        histByTitle.set(nt, histList.length - 1);
      } else {
        histList[hIdx] = { ...histList[hIdx], ...hEntry };
      }
      if (uid) void pushHistoryEntry(uid, hEntry);
    }

    if (aniListToken && alId) {
      const ok = await updateAniListProgress({
        token: aniListToken,
        mediaId: alId,
        progress: r.chapter,
        status: r.aniStatus,
      });
      if (ok) aniListSynced++;
      await new Promise((res) => setTimeout(res, 350));
    }

    onProgress?.(i + 1, rows.length);
  }

  histList.sort((a, b) => b.updatedAt - a.updatedAt);
  window.localStorage.setItem(KEYS.library, JSON.stringify(libMap));
  window.localStorage.setItem(KEYS.history, JSON.stringify(histList.slice(0, 120)));
  window.dispatchEvent(new Event("kuro-storage-change"));
  return { imported: rows.length, aniListSynced };
}