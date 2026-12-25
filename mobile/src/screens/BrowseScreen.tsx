import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Compass, Flame, Search, Sparkles } from "lucide-react-native";
import { MangaCard } from "../components/MangaCard";
import { browseUnified } from "../sources/unified";
import type { FormatFilter, MangaItem } from "../types";

interface Props {
  onOpenManga: (manga: MangaItem) => void;
}

const FORMATS: Array<[FormatFilter, string]> = [
  ["all", "All"],
  ["manhwa", "Manhwa"],
  ["manga", "Manga"],
  ["manhua", "Manhua"],
];

export function BrowseScreen({ onOpenManga }: Props) {
  const [mode, setMode] = useState<"popular" | "latest" | "search">("popular");
  const [format, setFormat] = useState<FormatFilter>("all");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<MangaItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    async (
      targetMode: "popular" | "latest" | "search",
      targetFormat: FormatFilter,
      targetPage: number,
      q?: string
    ) => {
      setLoading(true);
      try {
        const res = await browseUnified({
          mode: targetMode,
          format: targetFormat,
          page: targetPage,
          query: q,
        });
        setItems((prev) =>
          targetPage === 1 ? res.items : [...prev, ...res.items]
        );
        setHasNextPage(res.hasNextPage);
        setPage(res.page);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void load(mode === "search" ? "popular" : mode, format, 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [format]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Compass size={22} color="#818cf8" />
          <Text style={styles.title}>Browse Catalog</Text>
        </View>

        <View style={styles.searchRow}>
          <View style={styles.searchWrap}>
            <Search size={16} color="#71717a" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => {
                const q = query.trim();
                if (!q) {
                  setMode("popular");
                  void load("popular", format, 1);
                } else {
                  setMode("search");
                  void load("search", format, 1, q);
                }
              }}
              returnKeyType="search"
              placeholder="Search Manga & Manhwa..."
              placeholderTextColor="#71717a"
              style={styles.searchInput}
            />
          </View>
        </View>
      </View>

      <View style={styles.filtersRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.formatList}
        >
          {FORMATS.map(([key, label]) => (
            <TouchableOpacity
              key={key}
              onPress={() => setFormat(key)}
              style={[styles.pill, format === key && styles.pillActive]}
            >
              <Text
                style={[styles.pillText, format === key && styles.pillTextActive]}
              >
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.modeToggle}>
          <TouchableOpacity
            onPress={() => {
              setMode("popular");
              setQuery("");
              void load("popular", format, 1);
            }}
            style={[styles.modeBtn, mode === "popular" && styles.modeBtnActive]}
          >
            <Flame size={13} color={mode === "popular" ? "#fb923c" : "#71717a"} />
            <Text
              style={[
                styles.modeText,
                mode === "popular" && styles.modeTextActive,
              ]}
            >
              Popular
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              setMode("latest");
              setQuery("");
              void load("latest", format, 1);
            }}
            style={[styles.modeBtn, mode === "latest" && styles.modeBtnActive]}
          >
            <Sparkles size={13} color={mode === "latest" ? "#818cf8" : "#71717a"} />
            <Text
              style={[
                styles.modeText,
                mode === "latest" && styles.modeTextActive,
              ]}
            >
              Latest
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading && items.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#6366f1" />
          <Text style={styles.loadingText}>Loading unified catalog...</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          numColumns={3}
          keyExtractor={(item) => `${item.sourceId}:${item.id}`}
          contentContainerStyle={styles.grid}
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (hasNextPage && !loading) {
              void load(mode, format, page + 1, mode === "search" ? query : undefined);
            }
          }}
          ListFooterComponent={
            loading ? (
              <ActivityIndicator
                style={{ marginVertical: 16 }}
                color="#6366f1"
              />
            ) : undefined
          }
          renderItem={({ item }) => (
            <MangaCard manga={item} onPress={() => onOpenManga(item)} />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#09090b" },
  header: { paddingHorizontal: 14, paddingTop: 10, gap: 10 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { color: "#ffffff", fontSize: 22, fontWeight: "700" },
  searchRow: { flexDirection: "row", gap: 8 },
  searchWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#18181b",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#27272a",
    paddingHorizontal: 10,
    height: 40,
    gap: 8,
  },
  searchInput: { flex: 1, color: "#f4f4f5", fontSize: 14 },
  filtersRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  formatList: { gap: 6, alignItems: "center" },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#27272a",
  },
  pillActive: { backgroundColor: "#4f46e5", borderColor: "#6366f1" },
  pillText: { color: "#a1a1aa", fontSize: 12, fontWeight: "600" },
  pillTextActive: { color: "#ffffff" },
  modeToggle: {
    flexDirection: "row",
    backgroundColor: "#18181b",
    borderRadius: 10,
    padding: 2,
    borderWidth: 1,
    borderColor: "#27272a",
  },
  modeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  modeBtnActive: { backgroundColor: "#27272a" },
  modeText: { color: "#71717a", fontSize: 11, fontWeight: "600" },
  modeTextActive: { color: "#ffffff" },
  grid: { padding: 10, paddingBottom: 24 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
  loadingText: { color: "#a1a1aa", fontSize: 13 },
});