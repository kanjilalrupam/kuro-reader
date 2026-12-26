import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Pause, Play, Search, Trash2, X } from "lucide-react-native";
import { TopBarAvatar } from "../components/TopBarAvatar";
import {
  applyCachedAniList,
  enrichWithAniList,
  fetchAniListUserMangaList,
  hydrateAniListCache,
  type AniListListEntry,
} from "../sources/anilist";
import { browseUnified } from "../sources/unified";
import { useAniListAuth, useHistory, useHistoryPaused } from "../storage/store";
import { useTheme } from "../theme";
import type { Chapter, HistoryEntry, MangaItem } from "../types";

interface Props {
  onOpenReader: (manga: MangaItem, chapter: Chapter) => void;
  onOpenManga?: (manga: MangaItem) => void;
  onOpenAccount: () => void;
  scrollToTopTick?: number;
}

type MergedHistoryItem =
  | { kind: "local"; entry: HistoryEntry; updatedAt: number; aniList?: AniListListEntry }
  | { kind: "anilist"; aniList: AniListListEntry; updatedAt: number };

let cachedAniHistory: AniListListEntry[] = [];

function normTitle(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function HistoryScreen({
  onOpenReader,
  onOpenManga,
  onOpenAccount,
  scrollToTopTick,
}: Props) {
  const { items, recordProgress, removeHistoryItem } = useHistory();
  const { paused, togglePaused } = useHistoryPaused();
  const { aniListSession } = useAniListAuth();
  const { colors } = useTheme();

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [undoItem, setUndoItem] = useState<HistoryEntry | null>(null);
  const [enrichedLocal, setEnrichedLocal] = useState(() =>
    items.map((h) => {
      if (h.sourceId === "anilist") return h;
      const m = applyCachedAniList([
        { title: h.mangaTitle, coverUrl: h.coverUrl, coverHeaders: h.coverHeaders },
      ])[0];
      return { ...h, mangaTitle: m.title, coverUrl: m.coverUrl, coverHeaders: m.coverHeaders };
    })
  );
  const [aniListItems, setAniListItems] = useState<AniListListEntry[]>(cachedAniHistory);
  const scrollRef = useRef<React.ElementRef<typeof ScrollView> | null>(null);

  useEffect(() => {
    if (scrollToTopTick) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [scrollToTopTick]);

  useEffect(() => {
    let active = true;
    void hydrateAniListCache().then(() => {
      if (!active) return;
      setEnrichedLocal(
        items.map((h) => {
          if (h.sourceId === "anilist") return h;
          const m = applyCachedAniList([
            { title: h.mangaTitle, coverUrl: h.coverUrl, coverHeaders: h.coverHeaders },
          ])[0];
          return { ...h, mangaTitle: m.title, coverUrl: m.coverUrl, coverHeaders: m.coverHeaders };
        })
      );
      const need = items.filter((h) => h.sourceId !== "anilist");
      if (need.length === 0) return;
      void enrichWithAniList(
        need.map((h) => ({ title: h.mangaTitle, coverUrl: h.coverUrl, coverHeaders: h.coverHeaders })),
        48
      ).then((res) => {
        if (!active) return;
        const mapByTitle = new Map(res.map((r, idx) => [need[idx].id, r]));
        setEnrichedLocal(
          items.map((h) => {
            const r = mapByTitle.get(h.id);
            if (!r) return h;
            return {
              ...h,
              mangaTitle: r.title || h.mangaTitle,
              coverUrl: r.coverUrl || h.coverUrl,
              coverHeaders: r.coverUrl ? undefined : h.coverHeaders,
            };
          })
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

  const sections = useMemo(() => {
    const aniByTitle = new Map<string, AniListListEntry>();
    for (const a of aniListItems) aniByTitle.set(normTitle(a.title), a);

    const usedSeries = new Set<string>();
    const all: MergedHistoryItem[] = [];

    for (const entry of enrichedLocal) {
      const nt = normTitle(entry.mangaTitle);
      if (usedSeries.has(nt)) continue; // One row per series
      usedSeries.add(nt);
      const match = aniByTitle.get(nt);
      all.push({
        kind: "local",
        entry,
        updatedAt: entry.updatedAt,
        aniList: match,
      });
    }

    for (const a of aniListItems) {
      const nt = normTitle(a.title);
      if (usedSeries.has(nt)) continue;
      usedSeries.add(nt);
      all.push({ kind: "anilist", aniList: a, updatedAt: a.updatedAt });
    }

    const filtered = query.trim()
      ? all.filter((m) => {
          const t = m.kind === "local" ? m.entry.mangaTitle : m.aniList.title;
          return t.toLowerCase().includes(query.trim().toLowerCase());
        })
      : all;

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfYesterday = startOfToday - 86400000;

    const groups: Array<{ label: string; items: MergedHistoryItem[] }> = [
      { label: "Today", items: [] },
      { label: "Yesterday", items: [] },
      { label: "Earlier", items: [] },
    ];

    for (const item of filtered) {
      if (item.updatedAt >= startOfToday) groups[0].items.push(item);
      else if (item.updatedAt >= startOfYesterday) groups[1].items.push(item);
      else groups[2].items.push(item);
    }

    return groups.filter((g) => g.items.length > 0);
  }, [enrichedLocal, aniListItems, query]);

  async function handleOpenAniList(a: AniListListEntry) {
    if (!onOpenManga) return;
    const res = await browseUnified({
      mode: "search",
      format: "all",
      query: a.title,
      page: 1,
    });
    const nt = normTitle(a.title);
    const match = res.items.find((it) => normTitle(it.title) === nt) ?? res.items[0];
    if (match) {
      onOpenManga({ ...match, title: a.title, coverUrl: a.coverUrl || match.coverUrl });
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll}>
        <View style={styles.topBar}>
          <Text style={[styles.title, { color: colors.text }]}>History</Text>
          <View style={styles.topActions}>
            <TouchableOpacity
              onPress={() => void togglePaused()}
              style={[
                styles.iconBtn,
                {
                  backgroundColor: paused ? colors.accentSoft : colors.surface,
                  borderColor: paused ? colors.accent : colors.border,
                },
              ]}
              accessibilityLabel="Pause history"
            >
              {paused ? (
                <Play size={16} color={colors.accent} />
              ) : (
                <Pause size={16} color={colors.text} />
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setQuery("");
              }}
              style={[
                styles.iconBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {searchOpen ? (
                <X size={18} color={colors.text} />
              ) : (
                <Search size={18} color={colors.text} />
              )}
            </TouchableOpacity>
            <TopBarAvatar onPress={onOpenAccount} />
          </View>
        </View>

        {paused && (
          <View
            style={[
              styles.pausedBanner,
              { backgroundColor: colors.accentSoft, borderColor: colors.accent },
            ]}
          >
            <Text style={{ color: colors.accent, fontSize: 12, fontWeight: "600" }}>
              History recording is paused
            </Text>
          </View>
        )}

        {searchOpen && (
          <View
            style={[
              styles.searchWrap,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Search size={15} color={colors.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              autoFocus
              placeholder="Search history..."
              placeholderTextColor={colors.textMuted}
              style={[styles.searchInput, { color: colors.text }]}
            />
          </View>
        )}

        {sections.length === 0 ? (
          <View style={styles.center}>
            <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
              No reading history yet.
            </Text>
          </View>
        ) : (
          sections.map((sec) => (
            <View key={sec.label} style={styles.section}>
              <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
                {sec.label}
              </Text>
              {sec.items.map((item) => {
                if (item.kind === "local") {
                  const e = item.entry;
                  return (
                    <View
                      key={`local:${e.id}`}
                      style={[
                        styles.row,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <Image
                        source={{ uri: e.coverUrl, headers: e.coverHeaders }}
                        style={styles.thumb}
                      />
                      <View style={{ flex: 1 }}>
                        <Text
                          numberOfLines={1}
                          style={[styles.mangaTitle, { color: colors.text }]}
                        >
                          {e.mangaTitle}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[styles.subText, { color: colors.textSecondary }]}
                        >
                          {e.chapterTitle}, page {e.page} of {e.totalPages}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => {
                          setUndoItem(e);
                          void removeHistoryItem(e.id);
                          setTimeout(() => setUndoItem(null), 4500);
                        }}
                        style={styles.delIcon}
                      >
                        <Trash2 size={15} color={colors.textMuted} />
                      </TouchableOpacity>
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
                        style={[styles.resumeBtn, { backgroundColor: colors.accent }]}
                      >
                        <Text style={[styles.resumeText, { color: colors.textOnAccent }]}>
                          Resume
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                }

                const a = item.aniList;
                return (
                  <View
                    key={`ani:${a.mediaId}`}
                    style={[
                      styles.row,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <Image source={{ uri: a.coverUrl }} style={styles.thumb} />
                    <View style={{ flex: 1 }}>
                      <Text
                        numberOfLines={1}
                        style={[styles.mangaTitle, { color: colors.text }]}
                      >
                        {a.title}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.subText, { color: colors.textSecondary }]}
                      >
                        Ch. {a.progress}, from AniList
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => void handleOpenAniList(a)}
                      style={[styles.resumeBtn, { backgroundColor: colors.accent }]}
                    >
                      <Text style={[styles.resumeText, { color: colors.textOnAccent }]}>
                        Resume
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          ))
        )}
      </ScrollView>

      {undoItem && (
        <View
          style={[
            styles.snackbar,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text numberOfLines={1} style={{ color: colors.text, fontSize: 13, flex: 1 }}>
            Removed {undoItem.mangaTitle}
          </Text>
          <TouchableOpacity
            onPress={() => {
              void recordProgress(undoItem);
              setUndoItem(null);
            }}
          >
            <Text style={{ color: colors.accent, fontSize: 13, fontWeight: "700" }}>
              Undo
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingBottom: 28 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
  title: { fontSize: 22, fontWeight: "700" },
  topActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pausedBanner: {
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: 14 },
  center: { paddingVertical: 80, alignItems: "center" },
  section: { paddingHorizontal: 16, marginBottom: 16, gap: 8 },
  sectionLabel: { fontSize: 12, fontWeight: "700", textTransform: "uppercase" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  thumb: { width: 42, height: 63, borderRadius: 6 },
  mangaTitle: { fontSize: 14, fontWeight: "600" },
  subText: { fontSize: 12, marginTop: 2 },
  delIcon: { padding: 8 },
  resumeBtn: {
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  resumeText: { fontSize: 12, fontWeight: "700" },
  snackbar: {
    position: "absolute",
    bottom: 14,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
});