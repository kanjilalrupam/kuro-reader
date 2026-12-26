import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { ChevronDown, ChevronUp, Download, Check } from "lucide-react-native";
import { TopBarAvatar } from "../components/TopBarAvatar";
import { enrichWithAniList } from "../sources/anilist";
import { getChapterPages, getMangaDetails } from "../sources/unified";
import { downloadPagesToDisk } from "../storage/downloader";
import { useDownloads, useLibrary } from "../storage/store";
import { useTheme } from "../theme";
import type { Chapter, MangaItem } from "../types";

interface GroupedUpdate {
  manga: MangaItem;
  chapters: Chapter[];
  latestAt: number;
}

interface Props {
  onOpenReader: (manga: MangaItem, chapter: Chapter) => void;
  onOpenAccount: () => void;
  scrollToTopTick?: number;
}

export function UpdatesScreen({
  onOpenReader,
  onOpenAccount,
  scrollToTopTick,
}: Props) {
  const { list, entries, loaded } = useLibrary();
  const { downloads, saveDownloadedChapter } = useDownloads();
  const { colors } = useTheme();

  const [groups, setGroups] = useState<GroupedUpdate[]>([]);
  const [loading, setLoading] = useState(false);
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const listRef = useRef(list);
  listRef.current = list;
  const scrollRef = useRef<React.ElementRef<typeof ScrollView> | null>(null);

  useEffect(() => {
    if (scrollToTopTick) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [scrollToTopTick]);

  const refresh = useCallback(async () => {
    const current = listRef.current;
    if (current.length === 0) {
      setGroups([]);
      return;
    }
    setLoading(true);
    try {
      const enrichedMangas = await enrichWithAniList(
        current.slice(0, 12).map((e) => e.manga),
        12
      );
      const res = await Promise.all(
        current.slice(0, 12).map(async (entry, idx) => {
          const m = enrichedMangas[idx] ?? entry.manga;
          try {
            const d = await getMangaDetails(m.sourceId, m.id);
            const chs = d.chapters.slice(0, 5);
            const latestAt = chs[0]?.publishedAt
              ? new Date(chs[0].publishedAt).getTime()
              : Date.now() - idx * 3600 * 1000;
            return chs.length > 0 ? { manga: m, chapters: chs, latestAt } : null;
          } catch {
            return null;
          }
        })
      );
      const valid = res
        .filter((x): x is GroupedUpdate => Boolean(x))
        .sort((a, b) => b.latestAt - a.latestAt);
      setGroups(valid);
      setCheckedAt(Date.now());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (loaded && listRef.current.length > 0) {
      void refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  const sections = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    const startOfYesterday = startOfToday - 86400000;

    const buckets: Array<{ label: string; items: GroupedUpdate[] }> = [
      { label: "Today", items: [] },
      { label: "Yesterday", items: [] },
      { label: "Earlier", items: [] },
    ];

    for (const g of groups) {
      const readSet = new Set(
        entries[`${g.manga.sourceId}:${g.manga.id}`]?.readChapterIds ?? []
      );
      const chs = onlyUnread
        ? g.chapters.filter((c) => !readSet.has(c.id))
        : g.chapters;
      if (chs.length === 0) continue;
      const item = { ...g, chapters: chs };
      if (g.latestAt >= startOfToday) buckets[0].items.push(item);
      else if (g.latestAt >= startOfYesterday) buckets[1].items.push(item);
      else buckets[2].items.push(item);
    }
    return buckets.filter((b) => b.items.length > 0);
  }, [groups, entries, onlyUnread]);

  async function handleDownload(manga: MangaItem, ch: Chapter) {
    const key = `${ch.sourceId || manga.sourceId}:${manga.id}:${ch.id}`;
    if (downloads[key]) return;
    setDownloadingKey(key);
    try {
      const remotePages = await getChapterPages(ch.sourceId || manga.sourceId, ch.id);
      const { pages, sizeBytes } = await downloadPagesToDisk(key, remotePages);
      await saveDownloadedChapter({
        key,
        sourceId: ch.sourceId || manga.sourceId,
        mangaId: manga.id,
        mangaTitle: manga.title,
        coverUrl: manga.coverUrl,
        chapterId: ch.id,
        chapterTitle: ch.title,
        pages,
        sizeBytes,
        downloadedAt: Date.now(),
      });
    } finally {
      setDownloadingKey(null);
    }
  }

  const minsAgo = checkedAt
    ? Math.max(0, Math.round((Date.now() - checkedAt) / 60000))
    : null;

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView
        ref={scrollRef}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void refresh()}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        contentContainerStyle={styles.scroll}
      >
        <View style={styles.topBar}>
          <View>
            <Text style={[styles.title, { color: colors.text }]}>Updates</Text>
            <Text style={[styles.sub, { color: colors.textSecondary }]}>
              {minsAgo !== null
                ? `Checked ${minsAgo === 0 ? "just now" : `${minsAgo} min ago`}. Pull to refresh`
                : "Pull to refresh"}
            </Text>
          </View>
          <View style={styles.topActions}>
            <TouchableOpacity
              onPress={() => setOnlyUnread((v) => !v)}
              style={[
                styles.filterBtn,
                {
                  backgroundColor: onlyUnread ? colors.accent : colors.surface,
                  borderColor: onlyUnread ? colors.accent : colors.border,
                },
              ]}
            >
              <Text
                style={{
                  color: onlyUnread ? colors.textOnAccent : colors.text,
                  fontSize: 12,
                  fontWeight: "600",
                }}
              >
                {onlyUnread ? "Unread" : "Filter"}
              </Text>
            </TouchableOpacity>
            <TopBarAvatar onPress={onOpenAccount} />
          </View>
        </View>

        {loading && groups.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        ) : sections.length === 0 ? (
          <View style={styles.center}>
            <Text style={[styles.empty, { color: colors.textSecondary }]}>
              {list.length === 0
                ? "Add series to your Library to see new chapter updates."
                : "No recent updates found."}
            </Text>
          </View>
        ) : (
          sections.map((sec) => (
            <View key={sec.label} style={styles.section}>
              <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
                {sec.label}
              </Text>
              {sec.items.map((g) => {
                const k = `${g.manga.sourceId}:${g.manga.id}`;
                const isExp = expanded.has(k);
                const firstCh = g.chapters[0];
                const dlKey = `${firstCh.sourceId || g.manga.sourceId}:${g.manga.id}:${firstCh.id}`;
                const isDl = Boolean(downloads[dlKey]);
                const isBusy = downloadingKey === dlKey;

                return (
                  <View
                    key={k}
                    style={[
                      styles.card,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.row}>
                      <TouchableOpacity
                        onPress={() => onOpenReader(g.manga, firstCh)}
                        style={styles.rowMain}
                      >
                        {g.manga.coverUrl ? (
                          <Image
                            source={{
                              uri: g.manga.coverUrl,
                              headers: g.manga.coverHeaders,
                            }}
                            style={styles.thumb}
                          />
                        ) : null}
                        <View style={{ flex: 1 }}>
                          <Text
                            numberOfLines={1}
                            style={[styles.mangaTitle, { color: colors.text }]}
                          >
                            {g.manga.title}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={[styles.chSub, { color: colors.textSecondary }]}
                          >
                            {g.chapters.length > 1
                              ? `${g.chapters.length} new chapters`
                              : firstCh.title}
                          </Text>
                        </View>
                      </TouchableOpacity>

                      {g.chapters.length > 1 && (
                        <TouchableOpacity
                          onPress={() =>
                            setExpanded((prev) => {
                              const next = new Set(prev);
                              if (next.has(k)) next.delete(k);
                              else next.add(k);
                              return next;
                            })
                          }
                          style={styles.expandBtn}
                        >
                          {isExp ? (
                            <ChevronUp size={16} color={colors.textSecondary} />
                          ) : (
                            <ChevronDown size={16} color={colors.textSecondary} />
                          )}
                        </TouchableOpacity>
                      )}

                      <TouchableOpacity
                        onPress={() => void handleDownload(g.manga, firstCh)}
                        style={[
                          styles.dlBtn,
                          {
                            backgroundColor: isDl
                              ? colors.surfaceAlt
                              : colors.accentSoft,
                          },
                        ]}
                      >
                        {isBusy ? (
                          <ActivityIndicator size="small" color={colors.accent} />
                        ) : isDl ? (
                          <Check size={15} color={colors.textSecondary} />
                        ) : (
                          <Download size={15} color={colors.accent} />
                        )}
                      </TouchableOpacity>
                    </View>

                    {isExp && (
                      <View
                        style={[styles.expList, { borderTopColor: colors.border }]}
                      >
                        {g.chapters.map((ch) => (
                          <TouchableOpacity
                            key={ch.id}
                            onPress={() => onOpenReader(g.manga, ch)}
                            style={styles.expRow}
                          >
                            <Text
                              numberOfLines={1}
                              style={{ color: colors.text, fontSize: 13, flex: 1 }}
                            >
                              {ch.title}
                            </Text>
                            <Text style={{ color: colors.accent, fontSize: 12, fontWeight: "600" }}>
                              Read
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          ))
        )}
      </ScrollView>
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
    paddingBottom: 14,
  },
  title: { fontSize: 22, fontWeight: "700" },
  sub: { fontSize: 12, marginTop: 2 },
  topActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  filterBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: "center",
  },
  center: { paddingVertical: 80, alignItems: "center", paddingHorizontal: 24 },
  empty: { fontSize: 13, textAlign: "center" },
  section: { paddingHorizontal: 16, marginBottom: 16, gap: 8 },
  sectionLabel: { fontSize: 12, fontWeight: "700", textTransform: "uppercase" },
  card: { borderRadius: 12, borderWidth: 1, overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    gap: 8,
  },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  thumb: { width: 42, height: 63, borderRadius: 6 },
  mangaTitle: { fontSize: 14, fontWeight: "600" },
  chSub: { fontSize: 12, marginTop: 2 },
  expandBtn: { padding: 8 },
  dlBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  expList: { borderTopWidth: 1, paddingHorizontal: 12, paddingVertical: 6, gap: 8 },
  expRow: { flexDirection: "row", alignItems: "center", paddingVertical: 6 },
});