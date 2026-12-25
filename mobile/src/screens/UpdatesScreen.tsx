import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { RefreshCw, Sparkles } from "lucide-react-native";
import { enrichWithAniList } from "../sources/anilist";
import { getMangaDetails } from "../sources/unified";
import { useLibrary } from "../storage/store";
import { useTheme } from "../theme";
import type { Chapter, MangaItem } from "../types";

interface UpdateItem {
  manga: MangaItem;
  chapter: Chapter;
}

interface Props {
  onOpenReader: (manga: MangaItem, chapter: Chapter) => void;
}

export function UpdatesScreen({ onOpenReader }: Props) {
  const { list, loaded } = useLibrary();
  const { colors } = useTheme();
  const [updates, setUpdates] = useState<UpdateItem[]>([]);
  const [loading, setLoading] = useState(false);

  const listRef = useRef(list);
  listRef.current = list;

  const refresh = useCallback(async () => {
    const current = listRef.current;
    if (current.length === 0) {
      setUpdates([]);
      return;
    }
    setLoading(true);
    try {
      const enrichedMangas = await enrichWithAniList(current.slice(0, 10).map((e) => e.manga), 10);
      const results = await Promise.all(
        current.slice(0, 10).map(async (entry, idx) => {
          try {
            const m = enrichedMangas[idx] ?? entry.manga;
            const d = await getMangaDetails(m.sourceId, m.id);
            return d.chapters.slice(0, 3).map((chapter) => ({
              manga: m,
              chapter,
            }));
          } catch {
            return [];
          }
        })
      );
      const flat = results.flat().sort((a, b) => {
        const ta = a.chapter.publishedAt
          ? new Date(a.chapter.publishedAt).getTime()
          : 0;
        const tb = b.chapter.publishedAt
          ? new Date(b.chapter.publishedAt).getTime()
          : 0;
        return tb - ta;
      });
      setUpdates(flat);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (loaded && list.length > 0) {
      void refresh();
    }
  }, [loaded, list.length, refresh]);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Sparkles size={22} color="#818cf8" />
          <Text style={[styles.title, { color: colors.text }]}>Updates</Text>
        </View>
        <TouchableOpacity onPress={refresh} style={[styles.refreshBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <RefreshCw size={16} color={colors.text} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#6366f1" />
        </View>
      ) : updates.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.empty}>
            Add series to your Library to track chapter updates here.
          </Text>
        </View>
      ) : (
        <FlatList
          data={updates}
          keyExtractor={(item) => `${item.manga.sourceId}:${item.chapter.id}`}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => onOpenReader(item.manga, item.chapter)}
              style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Image
                source={{
                  uri: item.manga.coverUrl,
                  headers: item.manga.coverHeaders,
                }}
                style={styles.thumb}
              />
              <View style={styles.meta}>
                <Text numberOfLines={1} style={[styles.mangaTitle, { color: colors.text }]}>
                  {item.manga.title}
                </Text>
                <Text numberOfLines={1} style={styles.chTitle}>
                  {item.chapter.title}
                </Text>
                {item.chapter.publishedAt && (
                  <Text style={styles.date}>
                    {new Date(item.chapter.publishedAt).toLocaleDateString()}
                  </Text>
                )}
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
  refreshBtn: {
    padding: 8,
    borderRadius: 10,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#27272a",
  },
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
  thumb: { width: 46, height: 64, borderRadius: 8, backgroundColor: "#09090b" },
  meta: { flex: 1, gap: 3 },
  mangaTitle: { color: "#ffffff", fontSize: 14, fontWeight: "600" },
  chTitle: { color: "#a5b4fc", fontSize: 12 },
  date: { color: "#71717a", fontSize: 11 },
});