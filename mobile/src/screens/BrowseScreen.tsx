import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  AlertCircle,
  Compass,
  Flame,
  Moon,
  Sun,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from "lucide-react-native";
import { MangaCard } from "../components/MangaCard";
import { browseUnified } from "../sources/unified";
import { useTheme } from "../theme";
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
  const { mode: themeMode, colors, toggleTheme } = useTheme();
  const [mode, setMode] = useState<"popular" | "latest" | "search">("popular");
  const [format, setFormat] = useState<FormatFilter>("all");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<MangaItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (
      targetMode: "popular" | "latest" | "search",
      targetFormat: FormatFilter,
      targetPage: number,
      q?: string,
      isRefresh = false
    ) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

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
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load catalog");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    void load(mode === "search" ? "popular" : mode, format, 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [format]);

  function handleSearchSubmit() {
    const q = query.trim();
    if (!q) {
      setMode("popular");
      void load("popular", format, 1);
    } else {
      setMode("search");
      void load("search", format, 1, q);
    }
  }

  function handleReset() {
    setQuery("");
    setFormat("all");
    setMode("popular");
    void load("popular", "all", 1);
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Compact Top Row: Title + Popular/Latest Segmented Toggle */}
      <View style={styles.topRow}>
        <View style={styles.titleRow}>
          <Compass size={20} color="#818cf8" />
          <Text style={[styles.title, { color: colors.text }]}>Browse</Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TouchableOpacity
            onPress={toggleTheme}
            style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" }}
          >
            {themeMode === "dark" ? <Sun size={16} color="#fbbf24" /> : <Moon size={16} color="#4f46e5" />}
          </TouchableOpacity>
        <View style={[styles.modeToggle, { backgroundColor: colors.surface, borderColor: colors.border }]}>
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
      </View>

      {/* Search Bar with Clear Button */}
      <View style={styles.searchRow}>
        <View style={[styles.searchWrap, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Search size={16} color="#71717a" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={handleSearchSubmit}
            returnKeyType="search"
            placeholder="Search any title across all sources..."
            placeholderTextColor="#71717a"
            style={[styles.searchInput, { color: colors.text }]}
          />
          {query.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setQuery("");
                if (mode === "search") {
                  setMode("popular");
                  void load("popular", format, 1);
                }
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={16} color="#a1a1aa" />
            </TouchableOpacity>
          )}
        </View>
        {query.trim().length > 0 && (
          <TouchableOpacity
            onPress={handleSearchSubmit}
            style={styles.searchGoBtn}
          >
            <Text style={styles.searchGoText}>Go</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Dedicated Format Filter Strip */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.formatBar}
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

      {error ? (
        <View style={styles.center}>
          <AlertCircle size={32} color="#f87171" />
          <Text style={styles.errorTitle}>Could not load catalog</Text>
          <Text style={styles.errorSub}>{error}</Text>
          <TouchableOpacity onPress={handleReset} style={styles.retryBtn}>
            <RotateCcw size={15} color="#ffffff" />
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : loading && items.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#6366f1" />
          <Text style={styles.loadingText}>Loading unified catalog...</Text>
        </View>
      ) : items.length === 0 ? (
        <View style={styles.center}>
          <Search size={32} color="#52525b" />
          <Text style={styles.emptyTitle}>No titles found</Text>
          <Text style={styles.errorSub}>
            Try a different title or reset your format filter.
          </Text>
          <TouchableOpacity onPress={handleReset} style={styles.retryBtn}>
            <RotateCcw size={15} color="#ffffff" />
            <Text style={styles.retryText}>Reset Filters</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={items}
          numColumns={3}
          keyExtractor={(item) => `${item.sourceId}:${item.id}`}
          contentContainerStyle={styles.grid}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() =>
                void load(
                  mode,
                  format,
                  1,
                  mode === "search" ? query : undefined,
                  true
                )
              }
              tintColor="#818cf8"
              colors={["#6366f1"]}
            />
          }
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (hasNextPage && !loading) {
              void load(
                mode,
                format,
                page + 1,
                mode === "search" ? query : undefined
              );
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
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { color: "#ffffff", fontSize: 21, fontWeight: "700" },
  modeToggle: {
    flexDirection: "row",
    backgroundColor: "#18181b",
    borderRadius: 10,
    padding: 3,
    borderWidth: 1,
    borderColor: "#27272a",
  },
  modeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
  },
  modeBtnActive: { backgroundColor: "#27272a" },
  modeText: { color: "#71717a", fontSize: 12, fontWeight: "600" },
  modeTextActive: { color: "#ffffff" },
  searchRow: {
    flexDirection: "row",
    paddingHorizontal: 14,
    gap: 8,
    alignItems: "center",
  },
  searchWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#18181b",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#27272a",
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  searchInput: { flex: 1, color: "#f4f4f5", fontSize: 14 },
  searchGoBtn: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: "#4f46e5",
    alignItems: "center",
    justifyContent: "center",
  },
  searchGoText: { color: "#ffffff", fontSize: 13, fontWeight: "700" },
  formatBar: { maxHeight: 46, marginTop: 10, marginBottom: 4 },
  formatList: { paddingHorizontal: 14, gap: 8, alignItems: "center" },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#27272a",
  },
  pillActive: { backgroundColor: "#4f46e5", borderColor: "#6366f1" },
  pillText: { color: "#a1a1aa", fontSize: 12, fontWeight: "600" },
  pillTextActive: { color: "#ffffff" },
  grid: { paddingHorizontal: 10, paddingTop: 4, paddingBottom: 24 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 10,
  },
  loadingText: { color: "#a1a1aa", fontSize: 13 },
  emptyTitle: { color: "#ffffff", fontSize: 16, fontWeight: "700" },
  errorTitle: { color: "#fca5a5", fontSize: 16, fontWeight: "700" },
  errorSub: { color: "#71717a", fontSize: 13, textAlign: "center" },
  retryBtn: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#4f46e5",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryText: { color: "#ffffff", fontSize: 13, fontWeight: "600" },
});
