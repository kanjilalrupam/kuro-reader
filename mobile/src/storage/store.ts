import { deleteChapterFiles } from "./downloader";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Session, User } from "@supabase/supabase-js";
import { createContext, useContext, useCallback, useEffect, useMemo, useState } from "react";
import { Linking } from "react-native";
import { fetchAniListInfo, fetchAniListUserMangaList, updateAniListProgress } from "../sources/anilist";
import { fetchAniListCoversByIds, parseTrackingCsv } from "../sources/csv-import";
import { supabase } from "../lib/supabase";
import type {
  DownloadedChapter,
  HistoryEntry,
  LibraryCategory,
  LibraryEntry,
  MangaItem,
  ReaderSettings,
} from "../types";
import {
  clearCloudHistory,
  deleteLibraryEntry,
  pullAndMergeCloudData,
  pushHistoryEntry,
  pushLibraryEntry,
} from "./sync";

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
const subscriptions = {
  library: new Set<Listener>(),
  history: new Set<Listener>(),
  downloads: new Set<Listener>(),
  anilist: new Set<Listener>(),
};

function notify(topic?: keyof typeof subscriptions) {
  const targets = topic ? [subscriptions[topic]] : Object.values(subscriptions);
  targets.forEach(listeners => listeners.forEach(fn => fn()));
}

export function mangaKey(sourceId: string, mangaId: string): string {
  return `${sourceId}:${mangaId}`;
}

export function useAuthState() {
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
    const sanitized =
      metaName.replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 16) || "reader";
    const candidate =
      sanitized.length >= 3 ? sanitized : `user_${u.id.slice(0, 6)}`;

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
      await pullAndMergeCloudData(userId, KEYS.library, KEYS.history);
      notify();
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let currentId: string | undefined;
    const applySession = (next: Session | null) => {
      if (!active) return;
      setSession(next);
      setUser(next?.user ?? null);
      setLoading(false);
      if (next?.user.id === currentId) return;
      currentId = next?.user.id;
      setUsername(null);
      if (next) {
        void ensureProfile(next.user);
        void syncNow(next.user.id);
      }
    };
    let receivedEvent = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      receivedEvent = true;
      applySession(session);
    });
    void supabase.auth.getSession().then(({ data }) => {
      if (!receivedEvent) applySession(data.session);
    }).catch(() => {
      if (!receivedEvent) applySession(null);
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
        options: { data: { username: cleanName } },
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

  const getGoogleOAuthUrl = useCallback(async () => {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: "kuroreader://auth-callback",
        skipBrowserRedirect: true,
      },
    });
    if (error) throw error;
    if (!data?.url) throw new Error("Could not start Google Sign-In.");
    return data.url;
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
    getGoogleOAuthUrl,
    updateUsername,
    signOut,
    syncNow: () => (user ? syncNow(user.id) : Promise.resolve()),
  };
}

export const AuthContext = createContext<ReturnType<typeof useAuthState> | null>(null);

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("Missing AuthContext");
  return auth;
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
    subscriptions.library.add(reload);
    return () => {
      subscriptions.library.delete(reload);
    };
  }, [reload]);

  const addOrUpdateManga = useCallback(
    async (manga: MangaItem, category: LibraryCategory = "Reading") => {
      const raw = await AsyncStorage.getItem(KEYS.library);
      const prev = raw ? (JSON.parse(raw) as Record<string, LibraryEntry>) : {};
      const key = mangaKey(manga.sourceId, manga.id);
      const existing = prev[key];
      const entry: LibraryEntry = {
        manga,
        category,
        addedAt: existing?.addedAt ?? Date.now(),
        readChapterIds: existing?.readChapterIds ?? [],
        lastReadChapterId: existing?.lastReadChapterId,
        lastReadChapterTitle: existing?.lastReadChapterTitle,
        lastReadAt: existing?.lastReadAt ?? Date.now(),
      };
      const next: Record<string, LibraryEntry> = { ...prev, [key]: entry };
      await AsyncStorage.setItem(KEYS.library, JSON.stringify(next));
      setEntries(next);
      notify("library");

      const { data } = await supabase.auth.getUser();
      if (data.user) {
        void pushLibraryEntry(data.user.id, entry);
      }
    },
    []
  );

  const removeManga = useCallback(async (sourceId: string, mangaId: string) => {
    const raw = await AsyncStorage.getItem(KEYS.library);
    const prev = raw ? (JSON.parse(raw) as Record<string, LibraryEntry>) : {};
    const key = mangaKey(sourceId, mangaId);
    const next = { ...prev };
    delete next[key];
    await AsyncStorage.setItem(KEYS.library, JSON.stringify(next));
    setEntries(next);
    notify("library");

    const { data } = await supabase.auth.getUser();
    if (data.user) {
      void deleteLibraryEntry(data.user.id, key);
    }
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
      const updatedEntry: LibraryEntry = {
        ...existing,
        readChapterIds: Array.from(set),
        lastReadChapterId: read ? chapterId : existing.lastReadChapterId,
        lastReadChapterTitle:
          read && chapterTitle ? chapterTitle : existing.lastReadChapterTitle,
        lastReadAt: read ? Date.now() : existing.lastReadAt,
      };
      const next: Record<string, LibraryEntry> = {
        ...prev,
        [key]: updatedEntry,
      };
      await AsyncStorage.setItem(KEYS.library, JSON.stringify(next));
      setEntries(next);
      notify("library");

      const { data } = await supabase.auth.getUser();
      if (data.user) {
        void pushLibraryEntry(data.user.id, updatedEntry);
      }
    },
    []
  );

  return {
    entries,
    list: useMemo(() => Object.values(entries).sort((a, b) => b.addedAt - a.addedAt), [entries]),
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
    subscriptions.history.add(reload);
    return () => {
      subscriptions.history.delete(reload);
    };
  }, [reload]);

  const recordProgress = useCallback(
    async (entry: Omit<HistoryEntry, "id" | "updatedAt">) => {
      const raw = await AsyncStorage.getItem(KEYS.history);
      const prev = raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
      const id = `${entry.sourceId}:${entry.mangaId}:${entry.chapterId}`;
      const fullEntry: HistoryEntry = {
        ...entry,
        id,
        updatedAt: Date.now(),
      };
      const filtered = prev.filter(
        (h) =>
          !(
            h.sourceId === entry.sourceId &&
            h.mangaId === entry.mangaId &&
            h.chapterId === entry.chapterId
          )
      );
      const next = [fullEntry, ...filtered].slice(0, 100);
      await AsyncStorage.setItem(KEYS.history, JSON.stringify(next));
      setItems(next);
      notify("history");

      const { data } = await supabase.auth.getUser();
      if (data.user) {
        void pushHistoryEntry(data.user.id, fullEntry);
      }
    },
    []
  );

  const clearHistory = useCallback(async () => {
    await AsyncStorage.setItem(KEYS.history, JSON.stringify([]));
    setItems([]);
    notify("history");

    const { data } = await supabase.auth.getUser();
    if (data.user) {
      void clearCloudHistory(data.user.id);
    }
  }, []);

  const removeHistoryItem = useCallback(async (id: string) => {
    const raw = await AsyncStorage.getItem(KEYS.history);
    const cur: HistoryEntry[] = raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
    const next = cur.filter((h) => h.id !== id);
    await AsyncStorage.setItem(KEYS.history, JSON.stringify(next));
    setItems(next);
    notify("history");
  }, []);

  return { items, loaded, recordProgress, removeHistoryItem, clearHistory };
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
export interface AniListSession {
  token: string;
  name: string;
  avatar?: string;
}

const ANILIST_KEY = "kuro.mobile.anilist.v1";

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
  const entriesList = await fetchAniListUserMangaList(token, true);
  if (entriesList.length === 0) return 0;

  // 1. Import into Library (Collection)
  const rawLib = await AsyncStorage.getItem(KEYS.library);
  const libMap: Record<string, LibraryEntry> = rawLib ? (JSON.parse(rawLib) as Record<string, LibraryEntry>) : {};
  const existingByTitle = new Map<string, string>();
  for (const [k, v] of Object.entries(libMap)) {
    existingByTitle.set(normAniTitle(v.manga.title), k);
  }

  // 2. Import into History
  const rawHist = await AsyncStorage.getItem(KEYS.history);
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
            webUrl: a.siteUrl,
          },
          category: cat,
          addedAt: ts,
          readChapterIds: [],
          lastReadChapterTitle: chLabel,
          lastReadAt: ts,
        };
    libMap[existingKey] = nextLib;
    if (uid) void pushLibraryEntry(uid, nextLib);

    if (a.progress > 0) {
      const hIdx = histByTitle.get(nt);
      if (hIdx === undefined) {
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
  }

  histList.sort((a, b) => b.updatedAt - a.updatedAt);
  await AsyncStorage.setItem(KEYS.library, JSON.stringify(libMap));
  await AsyncStorage.setItem(KEYS.history, JSON.stringify(histList.slice(0, 120)));
  notify();
  return entriesList.length;
}

export function useAniListAuth() {
  const [aniListSession, setAniListSession] = useState<AniListSession | null>(null);
  const [importing, setImporting] = useState(false);

  const reload = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(ANILIST_KEY);
      setAniListSession(raw ? (JSON.parse(raw) as AniListSession) : null);
    } catch {
      setAniListSession(null);
    }
  }, []);

  useEffect(() => {
    void reload();
    const onUpdate = () => void reload();
    subscriptions.anilist.add(onUpdate);

    const handleUrl = async (url?: string | null) => {
      if (!url || !url.startsWith("kuroreader://anilist-callback")) return;
      const qIdx = url.indexOf("?");
      if (qIdx < 0) return;
      const params = new URLSearchParams(url.slice(qIdx + 1));
      const token = params.get("token");
      if (!token) return;
      const next: AniListSession = {
        token,
        name: params.get("name") || "AniList User",
        avatar: params.get("avatar") || undefined,
      };
      await AsyncStorage.setItem(ANILIST_KEY, JSON.stringify(next));
      setAniListSession(next);
      notify("anilist");
      void importAniListCollectionAndHistory(next.token);
    };

    void Linking.getInitialURL().then(handleUrl);
    const sub = Linking.addEventListener("url", (e: { url: string }) => void handleUrl(e.url));
    return () => {
      subscriptions.anilist.delete(onUpdate);
      sub.remove();
    };
  }, [reload]);

  const disconnectAniList = useCallback(async () => {
    await AsyncStorage.removeItem(ANILIST_KEY);
    setAniListSession(null);
    notify("anilist");
  }, []);

  const importAniListNow = useCallback(async () => {
    if (!aniListSession?.token) return 0;
    setImporting(true);
    try {
      return await importAniListCollectionAndHistory(aniListSession.token);
    } finally {
      setImporting(false);
    }
  }, [aniListSession?.token]);

  return { aniListSession, importing, importAniListNow, disconnectAniList };
}
export async function importCsvTrackingData(
  csvText: string,
  aniListToken?: string | null,
  onProgress?: (done: number, total: number) => void
): Promise<{ imported: number; aniListSynced: number }> {
  const rows = parseTrackingCsv(csvText);
  if (rows.length === 0) return { imported: 0, aniListSynced: 0 };

  const ids = rows.map((r) => r.aniListId).filter((id): id is number => Boolean(id));
  const coverMap = await fetchAniListCoversByIds(ids);

  const rawLib = await AsyncStorage.getItem(KEYS.library);
  const libMap: Record<string, LibraryEntry> = rawLib ? (JSON.parse(rawLib) as Record<string, LibraryEntry>) : {};
  const existingByTitle = new Map<string, string>();
  for (const [k, v] of Object.entries(libMap)) {
    existingByTitle.set(normAniTitle(v.manga.title), k);
  }

  const rawHist = await AsyncStorage.getItem(KEYS.history);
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
            webUrl: meta?.siteUrl,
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
  await AsyncStorage.setItem(KEYS.library, JSON.stringify(libMap));
  await AsyncStorage.setItem(KEYS.history, JSON.stringify(histList.slice(0, 120)));
  notify();
  return { imported: rows.length, aniListSynced };
}
const DOWNLOADS_KEY = "kuro.mobile.downloads.v1";
const DL_PREFS_KEY = "kuro.mobile.dlprefs.v1";
const HISTORY_PAUSED_KEY = "kuro.mobile.historyPaused.v1";

export function useHistoryPaused() {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(HISTORY_PAUSED_KEY)
      .then((v) => setPaused(v === "1"))
      .catch(() => {});
  }, []);

  const togglePaused = useCallback(async () => {
    setPaused((prev) => {
      const next = !prev;
      void AsyncStorage.setItem(HISTORY_PAUSED_KEY, next ? "1" : "0");
      return next;
    });
  }, []);

  return { paused, togglePaused };
}

export interface DownloadQueueItem {
  key: string;
  mangaTitle: string;
  chapterTitle: string;
  progress: number;
  status: "downloading" | "paused" | "failed";
}

export function useDownloads() {
  const [loaded, setLoaded] = useState(false);
  const [downloads, setDownloads] = useState<Record<string, DownloadedChapter>>({});
  const [queue, setQueue] = useState<DownloadQueueItem[]>([]);
  const [wifiOnly, setWifiOnly] = useState(true);
  const [deleteAfterRead, setDeleteAfterRead] = useState(false);

  const reload = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(DOWNLOADS_KEY);
      setDownloads(raw ? (JSON.parse(raw) as Record<string, DownloadedChapter>) : {});
      const pRaw = await AsyncStorage.getItem(DL_PREFS_KEY);
      if (pRaw) {
        const p = JSON.parse(pRaw) as { wifiOnly?: boolean; deleteAfterRead?: boolean };
        if (typeof p.wifiOnly === "boolean") setWifiOnly(p.wifiOnly);
        if (typeof p.deleteAfterRead === "boolean") setDeleteAfterRead(p.deleteAfterRead);
      }
    } catch {
      // ignore
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void reload();
    const onUpdate = () => void reload();
    subscriptions.downloads.add(onUpdate);
    return () => {
      subscriptions.downloads.delete(onUpdate);
    };
  }, [reload]);

  const savePrefs = useCallback(async (patch: { wifiOnly?: boolean; deleteAfterRead?: boolean }) => {
    const nextWifi = patch.wifiOnly ?? wifiOnly;
    const nextDel = patch.deleteAfterRead ?? deleteAfterRead;
    setWifiOnly(nextWifi);
    setDeleteAfterRead(nextDel);
    await AsyncStorage.setItem(DL_PREFS_KEY, JSON.stringify({ wifiOnly: nextWifi, deleteAfterRead: nextDel }));
  }, [wifiOnly, deleteAfterRead]);

  const saveDownloadedChapter = useCallback(async (entry: DownloadedChapter) => {
    const raw = await AsyncStorage.getItem(DOWNLOADS_KEY);
    const cur: Record<string, DownloadedChapter> = raw ? (JSON.parse(raw) as Record<string, DownloadedChapter>) : {};
    cur[entry.key] = entry;
    await AsyncStorage.setItem(DOWNLOADS_KEY, JSON.stringify(cur));
    setDownloads(cur);
    notify("downloads");
  }, []);

  const removeDownloadedChapter = useCallback(async (key: string) => {
    await deleteChapterFiles(key);
    const raw = await AsyncStorage.getItem(DOWNLOADS_KEY);
    const cur: Record<string, DownloadedChapter> = raw ? (JSON.parse(raw) as Record<string, DownloadedChapter>) : {};
    delete cur[key];
    await AsyncStorage.setItem(DOWNLOADS_KEY, JSON.stringify(cur));
    setDownloads(cur);
    notify("downloads");
  }, []);

  const removeDownloadedSeries = useCallback(async (sourceId: string, mangaId: string) => {
    const raw = await AsyncStorage.getItem(DOWNLOADS_KEY);
    const cur: Record<string, DownloadedChapter> = raw ? (JSON.parse(raw) as Record<string, DownloadedChapter>) : {};
    for (const k of Object.keys(cur)) {
      if (cur[k].sourceId === sourceId && cur[k].mangaId === mangaId) {
        await deleteChapterFiles(k);
        delete cur[k];
      }
    }
    await AsyncStorage.setItem(DOWNLOADS_KEY, JSON.stringify(cur));
    setDownloads(cur);
    notify("downloads");
  }, []);

  return {
    downloads,
    loaded,
    list: Object.values(downloads),
    queue,
    setQueue,
    wifiOnly,
    deleteAfterRead,
    savePrefs,
    saveDownloadedChapter,
    removeDownloadedChapter,
    removeDownloadedSeries,
  };
}