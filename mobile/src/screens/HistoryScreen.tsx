import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Clock, Play, Search, Trash2 } from "lucide-react-native";
import {
  applyCachedAniList,
  enrichWithAniList,
  fetchAniListUserMangaList,
  hydrateAniListCache,
  type AniListListEntry,
} from "../sources/anilist";

let cachedAniHistory: AniListListEntry[] = [];
import { browseUnified } from "../sources/unified";
import { useAniListAuth, useHistory } from "../storage/store";
import { useTheme } from "../theme";
import type { Chapter, HistoryEntry, MangaItem } from "../types";

interface Props {
  onOpenReader: (manga: MangaItem, chapter: Chapter) => void;
  onOpenManga?: (manga: MangaItem) => void;
}

type MergedHistoryItem =
  | { kind: "local"; entry: HistoryEntry; aniList?: AniListListEntry }
  | { kind: "anilist"; aniList: AniListListEntry };

function normTitle(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function HistoryScreen({ onOpenReader, onOpenManga }: Props) {
  const { items, clearHistory } = useHistory();
  const { aniListSession } = useAniListAuth();
  const { colors } = useTheme();
  const [enrichedLocal, setEnrichedLocal] = useState(() =>
    items.map((h) => {
      if (h.sourceId === "anilist") return h;
      const m = applyCachedAniList([{ title: h.mangaTitle, coverUrl: h.coverUrl, coverHeaders: h.coverHeaders }])[0];
      return { ...h, mangaTitle: m.title, coverUrl: m.coverUrl, coverHeaders: m.coverHeaders };
    })
  );
  const [aniListItems, setAniListItems] = useState<AniListListEntry[]>(cachedAniHistory);
  const [openingTitle, setOpeningTitle] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void hydrateAniListCache().then(() => {
      if (!active) return;
      setEnrichedLocal(
        items.map((h) => {
          if (h.sourceId === "anilist") return h;
          const m = applyCachedAniList([{ title: h.mangaTitle, coverUrl: h.coverUrl, coverHeaders: h.coverHeaders }])[0];
          return { ...h, mangaTitle: m.title, coverUrl: m.coverUrl, coverHeaders: m.coverHeaders };
        })
      );
      const need = items.filter((h) => h.sourceId !== "anilist");
      if (need.length === 0) return;
      void enrichWithAniList(
      items.map((h) => ({
        title: h.mangaTitle,
        coverUrl: h.coverUrl,
        coverHeaders: h.coverHeaders,
      })),
      48
    ).then((res) => {
      if (!active) return;
      setEnrichedLocal(
        items.map((h, i) => ({
          ...h,
          mangaTitle: res[i]?.title || h.mangaTitle,
          coverUrl: res[i]?.coverUrl || h.coverUrl,
          coverHeaders: res[i]?.coverUrl ? undefined : h.coverHeaders,
        }))
      );
    });
    });
    return () => {
      active = false;
    };
  }, [items]);

  useEffect(() => {
    if (!aniListSession?.token) {
      setAniListItems([]);
      return;
    }
    let active = true;
    void fetchAniListUserMangaList(aniListSession.token).then((list) => {
      if (active) {
        cachedAniHistory = list;
        setAniListItems(list);
      }
    });
    return () => {
      active = false;
    };
  }, [aniListSession?.token]);

  const merged = useMemo<MergedHistoryItem[]>(() => {
    const aniByTitle = new Map<string, AniListListEntry>();
    for (const a of aniListItems) {
      aniByTitle.set(normTitle(a.title), a);
    }

    const usedAni = new Set<number>();
    const out: MergedHistoryItem[] = enrichedLocal.map((entry) => {
      const match = aniByTitle.get(normTitle(entry.mangaTitle));
      if (match) usedAni.add(match.mediaId);
      return { kind: "local", entry, aniList: match };
    });

    for (const a of aniListItems) {
      if (usedAni.has(a.mediaId)) continue;
      out.push({ kind: "anilist", aniList: a });
    }

    return out;
  }, [enrichedLocal, aniListItems]);

  async function handleOpenAniListEntry(entry: AniListListEntry) {
    if (!onOpenManga) return;
    setOpeningTitle(entry.title);
    try {
      const res = await browseUnified({
        mode: "search",
        format: "all",
        query: entry.title,
        page: 1,
      });
      const nTarget = normTitle(entry.title);
      const match =
        res.items.find((it) => normTitle(it.title) === nTarget) ?? res.items[0];
      if (match) {
        onOpenManga({
          ...match,
          title: entry.title,
          coverUrl: entry.coverUrl || match.coverUrl,
        });
      }
    } finally {
      setOpeningTitle(null);
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Clock size={22} color="#818cf8" />
          <Text style={[styles.title, { color: colors.text }]}>History</Text>
          {aniListItems.length > 0 && (
            <View style={styles.aniSyncPill}>
              <Text style={styles.aniSyncText}>AniList Synced</Text>
            </View>
          )}
        </View>
        {items.length > 0 && (
          <TouchableOpacity onPress={clearHistory} style={styles.clearBtn}>
            <Trash2 size={15} color="#fca5a5" />
            <Text style={styles.clearText}>Clear</Text>
          </TouchableOpacity>
        )}
      </View>

      {merged.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.empty}>
            No reading history yet. Open any chapter or connect AniList to sync!
          </Text>
        </View>
      ) : (
        <FlatList
          data={merged}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
          removeClippedSubviews
          keyExtractor={(item) =>
            item.kind === "local"
              ? `local:${item.entry.id}`
              : `anilist:${item.aniList.mediaId}`
          }
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            if (item.kind === "local") {
              const e = item.entry;
              const pct =
                e.totalPages > 0 ? Math.round((e.page / e.totalPages) * 100) : 0;
              return (
                <TouchableOpacity
                  onPress={() =>
                    onOpenReader(
                      {
                        id: e.mangaId,
                        sourceId: e.sourceId,
                        title: e.mangaTitle,
                        coverUrl: e.coverUrl,
                        coverHeaders: e.coverHeaders,
                      },
                      {
                        id: e.chapterId,
                        mangaId: e.mangaId,
                        sourceId: e.sourceId,
                        title: e.chapterTitle,
                        chapterNumber: null,
                        lang: "en",
                      }
                    )
                  }
                  style={[
                    styles.row,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Image
                    source={{ uri: e.coverUrl, headers: e.coverHeaders }}
                    style={styles.thumb}
                  />
                  <View style={styles.meta}>
                    <Text
                      numberOfLines={1}
                      style={[styles.mangaTitle, { color: colors.text }]}
                    >
                      {e.mangaTitle}
                    </Text>
                    <Text numberOfLines={1} style={styles.chTitle}>
                      {e.chapterTitle}
                      {item.aniList ? ` • AniList Ch. ${item.aniList.progress}` : ""}
                    </Text>
                    <View style={{ gap: 4 }}>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <Text style={styles.progress}>
                          Page {e.page} / {e.totalPages}
                        </Text>
                        <Text style={styles.pctText}>{pct}%</Text>
                      </View>
                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.barFill,
                            { width: `${Math.min(100, pct)}%` },
                          ]}
                        />
                      </View>
                    </View>
                  </View>
                  <View style={styles.playBtn}>
                    <Play size={15} color="#ffffff" />
                  </View>
                </TouchableOpacity>
              );
            }

            const a = item.aniList;
            const total = a.totalChapters;
            const pct =
              total && total > 0
                ? Math.min(100, Math.round((a.progress / total) * 100))
                : a.status === "COMPLETED"
                ? 100
                : 0;
            const isOpening = openingTitle === a.title;

            return (
              <TouchableOpacity
                onPress={() => void handleOpenAniListEntry(a)}
                style={[
                  styles.row,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Image source={{ uri: a.coverUrl }} style={styles.thumb} />
                <View style={styles.meta}>
                  <Text
                    numberOfLines={1}
                    style={[styles.mangaTitle, { color: colors.text }]}
                  >
                    {a.title}
                  </Text>
                  <Text numberOfLines={1} style={styles.chTitle}>
                    AniList • {a.status}
                  </Text>
                  <View style={{ gap: 4 }}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <Text style={styles.progress}>
                        Ch. {a.progress}
                        {total ? ` / ${total}` : ""}
                      </Text>
                      {pct > 0 && <Text style={styles.pctText}>{pct}%</Text>}
                    </View>
                    {pct > 0 && (
                      <View style={styles.barTrack}>
                        <View style={[styles.barFill, { width: `${pct}%` }]} />
                      </View>
                    )}
                  </View>
                </View>
                <View style={[styles.playBtn, { backgroundColor: "#0284c7" }]}>
                  {isOpening ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Search size={15} color="#ffffff" />
                  )}
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#09090b" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { color: "#ffffff", fontSize: 22, fontWeight: "700" },
  aniSyncPill: {
    backgroundColor: "rgba(2,132,199,0.16)",
    borderWidth: 1,
    borderColor: "rgba(56,189,248,0.35)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  aniSyncText: { color: "#38bdf8", fontSize: 10, fontWeight: "700" },
  clearBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "rgba(239,68,68,0.12)",
  },
  clearText: { color: "#fca5a5", fontSize: 12, fontWeight: "600" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  empty: { color: "#71717a", fontSize: 13, textAlign: "center" },
  list: { paddingHorizontal: 14, paddingBottom: 24, gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#18181b",
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: "#27272a",
  },
  thumb: { width: 48, height: 68, borderRadius: 8, backgroundColor: "#09090b" },
  meta: { flex: 1, gap: 3 },
  mangaTitle: { color: "#ffffff", fontSize: 14, fontWeight: "600" },
  chTitle: { color: "#a1a1aa", fontSize: 12 },
  progress: { color: "#71717a", fontSize: 11 },
  pctText: { color: "#818cf8", fontSize: 11, fontWeight: "700" },
  barTrack: {
    height: 3,
    borderRadius: 999,
    backgroundColor: "rgba(129,140,248,0.18)",
    overflow: "hidden",
  },
  barFill: { height: 3, borderRadius: 999, backgroundColor: "#6366f1" },
  playBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "#4f46e5",
    alignItems: "center",
    justifyContent: "center",
  },
});