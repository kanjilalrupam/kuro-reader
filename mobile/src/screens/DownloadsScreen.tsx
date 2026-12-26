import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Trash2,
  User,
} from "lucide-react-native";
import { useDownloads } from "../storage/store";
import { useTheme } from "../theme";
import type { Chapter, DownloadedChapter, MangaItem } from "../types";

interface Props {
  onBack?: () => void;
  onOpenAccount?: () => void;
  scrollToTopTick?: number;
  onOpenSeries: (sourceId: string, mangaId: string, title: string, coverUrl: string) => void;
  onOpenReader?: (manga: MangaItem, chapter: Chapter) => void;
}

export function DownloadsScreen({
  onBack,
  onOpenAccount,
  scrollToTopTick,
  onOpenSeries,
  onOpenReader,
}: Props) {
  const { colors } = useTheme();
  const {
    list,
    queue,
    wifiOnly,
    deleteAfterRead,
    savePrefs,
    removeDownloadedChapter,
    removeDownloadedSeries,
  } = useDownloads();

  const [managing, setManaging] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const scrollRef = useRef<React.ElementRef<typeof ScrollView> | null>(null);

  useEffect(() => {
    if (scrollToTopTick) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [scrollToTopTick]);

  const grouped = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        sourceId: string;
        mangaId: string;
        mangaTitle: string;
        coverUrl: string;
        count: number;
        sizeBytes: number;
        chapters: DownloadedChapter[];
      }
    >();
    for (const ch of list) {
      const k = `${ch.sourceId}:${ch.mangaId}`;
      const prev = map.get(k);
      if (prev) {
        prev.count += 1;
        prev.sizeBytes += ch.sizeBytes || 0;
        prev.chapters.push(ch);
      } else {
        map.set(k, {
          key: k,
          sourceId: ch.sourceId,
          mangaId: ch.mangaId,
          mangaTitle: ch.mangaTitle,
          coverUrl: ch.coverUrl,
          count: 1,
          sizeBytes: ch.sizeBytes || 0,
          chapters: [ch],
        });
      }
    }
    return Array.from(map.values()).map((g) => ({
      ...g,
      chapters: [...g.chapters].sort((a, b) => b.downloadedAt - a.downloadedAt),
    }));
  }, [list]);

  const totalMb = (
    list.reduce((acc, item) => acc + (item.sizeBytes || 0), 0) /
    (1024 * 1024)
  ).toFixed(1);

  const selectedBytes = grouped
    .filter((g) => selected.has(g.key))
    .reduce((acc, g) => acc + g.sizeBytes, 0);

  function toggleSelect(k: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }

  function toggleExpand(k: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }

  function confirmDeleteSelected() {
    if (selected.size === 0) return;
    const mb = (selectedBytes / (1024 * 1024)).toFixed(1);
    Alert.alert(
      "Remove downloads",
      `Free ${mb} MB by deleting ${selected.size} downloaded series?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            for (const g of grouped) {
              if (selected.has(g.key)) {
                await removeDownloadedSeries(g.sourceId, g.mangaId);
              }
            }
            setSelected(new Set());
            setManaging(false);
          },
        },
      ]
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll}>
        <View style={styles.topBar}>
          <View style={styles.titleRow}>
            {onBack && (
              <TouchableOpacity onPress={onBack} style={styles.iconBtn}>
                <ArrowLeft size={20} color={colors.text} />
              </TouchableOpacity>
            )}
            <View>
              <Text style={[styles.title, { color: colors.text }]}>Downloads</Text>
              <Text style={[styles.sub, { color: colors.textSecondary }]}>
                {totalMb} MB used · {list.length} {list.length === 1 ? "chapter" : "chapters"} on device
              </Text>
            </View>
          </View>
          <View style={styles.topActions}>
            {grouped.length > 0 && (
              <TouchableOpacity
                onPress={() => {
                  setManaging((v) => !v);
                  setSelected(new Set());
                }}
                style={[
                  styles.manageBtn,
                  {
                    backgroundColor: managing ? colors.accent : colors.surface,
                    borderColor: managing ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.manageLink,
                    { color: managing ? colors.textOnAccent : colors.text },
                  ]}
                >
                  {managing ? "Done" : "Manage"}
                </Text>
              </TouchableOpacity>
            )}
            {onOpenAccount && (
              <TouchableOpacity
                onPress={onOpenAccount}
                style={[
                  styles.accountBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <User size={18} color={colors.text} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {queue.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Queue
            </Text>
            {queue.map((q) => (
              <View
                key={q.key}
                style={[
                  styles.row,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={[styles.rowTitle, { color: colors.text }]}>
                    {q.mangaTitle}, {q.chapterTitle}
                  </Text>
                  <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                    {q.status === "failed" ? "Failed" : `${q.progress}%`}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Saved Offline
          </Text>
          {grouped.length === 0 ? (
            <View
              style={[
                styles.emptyBox,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Download size={28} color={colors.textMuted} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                No offline chapters yet
              </Text>
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                Tap Download on any chapter from a series or Updates to save it for offline reading.
              </Text>
            </View>
          ) : (
            grouped.map((g) => {
              const isSel = selected.has(g.key);
              const isExp = expanded.has(g.key);
              const mb = (g.sizeBytes / (1024 * 1024)).toFixed(1);
              return (
                <View
                  key={g.key}
                  style={[
                    styles.seriesCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <TouchableOpacity
                    onPress={() => {
                      if (managing) toggleSelect(g.key);
                      else onOpenSeries(g.sourceId, g.mangaId, g.mangaTitle, g.coverUrl);
                    }}
                    style={styles.seriesHeader}
                  >
                    {managing && (
                      <View
                        style={[
                          styles.checkBox,
                          {
                            borderColor: isSel ? colors.accent : colors.border,
                            backgroundColor: isSel ? colors.accent : "transparent",
                          },
                        ]}
                      >
                        {isSel && <Check size={12} color={colors.textOnAccent} />}
                      </View>
                    )}
                    {g.coverUrl ? (
                      <Image source={{ uri: g.coverUrl }} style={styles.thumb} />
                    ) : (
                      <View style={[styles.thumb, { backgroundColor: colors.surfaceAlt }]} />
                    )}
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={[styles.rowTitle, { color: colors.text }]}>
                        {g.mangaTitle}
                      </Text>
                      <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                        {g.count} {g.count === 1 ? "chapter" : "chapters"} · {mb} MB
                      </Text>
                    </View>
                    {!managing && (
                      <TouchableOpacity
                        onPress={() => toggleExpand(g.key)}
                        hitSlop={10}
                        style={styles.expandBtn}
                      >
                        {isExp ? (
                          <ChevronDown size={18} color={colors.textSecondary} />
                        ) : (
                          <ChevronRight size={18} color={colors.textSecondary} />
                        )}
                      </TouchableOpacity>
                    )}
                  </TouchableOpacity>

                  {isExp && !managing && (
                    <View style={[styles.chList, { borderTopColor: colors.border }]}>
                      {g.chapters.map((ch) => (
                        <View key={ch.key} style={styles.chRow}>
                          <TouchableOpacity
                            style={{ flex: 1 }}
                            onPress={() => {
                              if (onOpenReader) {
                                onOpenReader(
                                  {
                                    id: g.mangaId,
                                    sourceId: g.sourceId,
                                    title: g.mangaTitle,
                                    coverUrl: g.coverUrl,
                                  },
                                  {
                                    id: ch.chapterId,
                                    mangaId: g.mangaId,
                                    sourceId: ch.sourceId,
                                    title: ch.chapterTitle,
                                    chapterNumber: null,
                                    lang: "en",
                                  }
                                );
                              } else {
                                onOpenSeries(g.sourceId, g.mangaId, g.mangaTitle, g.coverUrl);
                              }
                            }}
                          >
                            <Text numberOfLines={1} style={[styles.chTitle, { color: colors.text }]}>
                              {ch.chapterTitle}
                            </Text>
                            <Text style={[styles.chSub, { color: colors.textSecondary }]}>
                              {ch.pages.length} pages · {(ch.sizeBytes / (1024 * 1024)).toFixed(1)} MB
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => void removeDownloadedChapter(ch.key)}
                            hitSlop={8}
                            style={styles.trashBtn}
                          >
                            <Trash2 size={15} color={colors.textMuted} />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
            })
          )}
        </View>

        {managing && selected.size > 0 && (
          <TouchableOpacity
            onPress={confirmDeleteSelected}
            style={[styles.deleteBar, { backgroundColor: colors.accent }]}
          >
            <Trash2 size={16} color={colors.textOnAccent} />
            <Text style={[styles.deleteBarText, { color: colors.textOnAccent }]}>
              Delete selected ({(selectedBytes / (1024 * 1024)).toFixed(1)} MB)
            </Text>
          </TouchableOpacity>
        )}

        <View
          style={[
            styles.prefsCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.prefRow}>
            <Text style={[styles.prefLabel, { color: colors.text }]}>
              Download on Wi-Fi only
            </Text>
            <Switch
              value={wifiOnly}
              onValueChange={(v) => void savePrefs({ wifiOnly: v })}
              trackColor={{ true: colors.accent, false: colors.surfaceAlt }}
            />
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.prefRow}>
            <Text style={[styles.prefLabel, { color: colors.text }]}>
              Delete after reading
            </Text>
            <Switch
              value={deleteAfterRead}
              onValueChange={(v) => void savePrefs({ deleteAfterRead: v })}
              trackColor={{ true: colors.accent, false: colors.surfaceAlt }}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 40, gap: 16 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  iconBtn: { padding: 4 },
  title: { fontSize: 22, fontWeight: "700" },
  sub: { fontSize: 12, marginTop: 2 },
  topActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  manageBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  manageLink: { fontSize: 13, fontWeight: "600" },
  accountBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  section: { gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: "700" },
  emptyBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: { fontSize: 15, fontWeight: "700" },
  emptyText: { fontSize: 13, textAlign: "center", lineHeight: 19 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  seriesCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  seriesHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
  },
  expandBtn: { padding: 4 },
  chList: { borderTopWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  chRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    gap: 10,
  },
  chTitle: { fontSize: 13, fontWeight: "600" },
  chSub: { fontSize: 11, marginTop: 2 },
  trashBtn: { padding: 6 },
  checkBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  thumb: { width: 42, height: 58, borderRadius: 6 },
  rowTitle: { fontSize: 14, fontWeight: "600" },
  rowSub: { fontSize: 12, marginTop: 2 },
  deleteBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
  },
  deleteBarText: { fontSize: 14, fontWeight: "700" },
  prefsCard: { borderRadius: 14, borderWidth: 1, overflow: "hidden" },
  prefRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  prefLabel: { fontSize: 14, fontWeight: "500" },
  divider: { height: 1 },
});
