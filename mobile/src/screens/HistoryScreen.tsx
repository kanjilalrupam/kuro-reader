import React, { useEffect, useState } from "react";
import {
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Clock, Play, Trash2 } from "lucide-react-native";
import { enrichWithAniList } from "../sources/anilist";
import { useHistory } from "../storage/store";
import { useTheme } from "../theme";
import type { Chapter, MangaItem } from "../types";

interface Props {
  onOpenReader: (manga: MangaItem, chapter: Chapter) => void;
}

export function HistoryScreen({ onOpenReader }: Props) {
  const { items, clearHistory } = useHistory();
  const [enriched, setEnriched] = useState(items);

  useEffect(() => {
    setEnriched(items);
    if (items.length === 0) return;
    let active = true;
    void enrichWithAniList(
      items.map((h) => ({ title: h.mangaTitle, coverUrl: h.coverUrl, coverHeaders: h.coverHeaders })),
      48
    ).then((res) => {
      if (!active) return;
      setEnriched(
        items.map((h, i) => ({
          ...h,
          mangaTitle: res[i]?.title || h.mangaTitle,
          coverUrl: res[i]?.coverUrl || h.coverUrl,
          coverHeaders: res[i]?.coverUrl ? undefined : h.coverHeaders,
        }))
      );
    });
    return () => { active = false; };
  }, [items]);
  const { colors } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Clock size={22} color="#818cf8" />
          <Text style={[styles.title, { color: colors.text }]}>History</Text>
        </View>
        {items.length > 0 && (
          <TouchableOpacity onPress={clearHistory} style={styles.clearBtn}>
            <Trash2 size={15} color="#fca5a5" />
            <Text style={styles.clearText}>Clear</Text>
          </TouchableOpacity>
        )}
      </View>

      {items.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.empty}>
            No reading history yet. Open any chapter to start!
          </Text>
        </View>
      ) : (
        <FlatList
          data={enriched}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() =>
                onOpenReader(
                  {
                    id: item.mangaId,
                    sourceId: item.sourceId,
                    title: item.mangaTitle,
                    coverUrl: item.coverUrl,
                    coverHeaders: item.coverHeaders,
                  },
                  {
                    id: item.chapterId,
                    mangaId: item.mangaId,
                    sourceId: item.sourceId,
                    title: item.chapterTitle,
                    chapterNumber: null,
                    lang: "en",
                  }
                )
              }
              style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Image
                source={{ uri: item.coverUrl, headers: item.coverHeaders }}
                style={styles.thumb}
              />
              <View style={styles.meta}>
                <Text numberOfLines={1} style={[styles.mangaTitle, { color: colors.text }]}>
                  {item.mangaTitle}
                </Text>
                <Text numberOfLines={1} style={styles.chTitle}>
                  {item.chapterTitle}
                </Text>
                <View style={{ gap: 4 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                    <Text style={styles.progress}>
                      Page {item.page} / {item.totalPages}
                    </Text>
                    <Text style={styles.pctText}>
                      {item.totalPages > 0 ? Math.round((item.page / item.totalPages) * 100) : 0}%
                    </Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${item.totalPages > 0 ? Math.min(100, Math.round((item.page / item.totalPages) * 100)) : 0}%`,
                        },
                      ]}
                    />
                  </View>
                </View>
              </View>
              <View style={styles.playBtn}>
                <Play size={15} color="#ffffff" />
              </View>
            </TouchableOpacity>
          )}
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
  clearBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: "rgba(239,68,68,0.12)",
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.3)",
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
  barTrack: { height: 3, borderRadius: 999, backgroundColor: "rgba(129,140,248,0.18)", overflow: "hidden" },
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