import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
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
  Check,
  Compass,
  Flame,
  Moon,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from "lucide-react-native";
import { MangaCard } from "../components/MangaCard";
import { browseUnified, type StatusFilter } from "../sources/unified";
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

const STATUSES: Array<[StatusFilter, string]> = [
  ["all", "All Status"],
  ["ongoing", "Ongoing"],
  ["completed", "Completed"],
  ["hiatus", "Hiatus"],
  ["cancelled", "Cancelled"],
];

export function BrowseScreen({ onOpenManga }: Props) {
  const { mode: themeMode, colors, toggleTheme } = useTheme();
  const [mode, setMode] = useState<"popular" | "latest" | "search">("popular");
  const [format, setFormat] = useState<FormatFilter>("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<MangaItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);

  const load = useCallback(
    async (
      targetMode: "popular" | "latest" | "search",
      targetFormat: FormatFilter,
      targetStatus: StatusFilter,
      targetPage: number,
      targetQuery?: string,
      isRefresh = false
    ) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await browseUnified({
          mode: targetMode,
          format: targetFormat,
          status: targetStatus,
          query: targetQuery,
          page: targetPage,
        });
        setItems((prev) =>
          targetPage === 1 ? res.items : [...prev, ...res.items]
        );
        setPage(targetPage);
        setHasNextPage(res.hasNextPage);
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
    void load(
      mode,
      format,
      status,
      1,
      mode === "search" ? query : undefined
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, format, status]);

  function handleSearchSubmit() {
    if (!query.trim()) {
      setMode("popular");
      void load("popular", format, status, 1);
      return;
    }
    setMode("search");
    void load("search", format, status, 1, query.trim());
  }

  function handleReset() {
    setQuery("");
    setFormat("all");
    setStatus("all");
    setMode("popular");
    void load("popular", "all", "all", 1);
  }

  const activeFilterCount =
    (format !== "all" ? 1 : 0) + (status !== "all" ? 1 : 0);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Modern Header */}
      <View style={styles.topRow}>
        <View style={styles.titleRow}>
          <Compass size={21} color="#818cf8" />
          <Text style={[styles.title, { color: colors.text }]}>Explore</Text>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={toggleTheme}
            style={[
              styles.iconSquare,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {themeMode === "dark" ? (
              <Sun size={16} color="#fbbf24" />
            ) : (
              <Moon size={16} color="#4f46e5" />
            )}
          </TouchableOpacity>

          <View
            style={[
              styles.modeToggle,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <TouchableOpacity
              onPress={() => setMode("popular")}
              style={[styles.modeBtn, mode === "popular" && styles.modeBtnActive]}
            >
              <Flame
                size={12}
                color={mode === "popular" ? "#ffffff" : colors.textMuted}
              />
              <Text
                style={[
                  styles.modeText,
                  { color: colors.textMuted },
                  mode === "popular" && styles.modeTextActive,
                ]}
              >
                Popular
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setMode("latest")}
              style={[styles.modeBtn, mode === "latest" && styles.modeBtnActive]}
            >
              <Sparkles
                size={12}
                color={mode === "latest" ? "#ffffff" : colors.textMuted}
              />
              <Text
                style={[
                  styles.modeText,
                  { color: colors.textMuted },
                  mode === "latest" && styles.modeTextActive,
                ]}
              >
                Latest
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Search Bar + Filter Drawer Trigger */}
      <View style={styles.searchRow}>
        <View
          style={[
            styles.searchWrap,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Search size={16} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={handleSearchSubmit}
            returnKeyType="search"
            placeholder="Search manga, manhwa, manhua..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {query.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setQuery("");
                if (mode === "search") {
                  setMode("popular");
                  void load("popular", format, status, 1);
                }
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={16} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity
          onPress={() => setFilterOpen(true)}
          style={[
            styles.filterBtn,
            {
              backgroundColor:
                activeFilterCount > 0 ? "#4f46e5" : colors.surface,
              borderColor:
                activeFilterCount > 0 ? "#6366f1" : colors.border,
            },
          ]}
        >
          <SlidersHorizontal
            size={16}
            color={activeFilterCount > 0 ? "#ffffff" : colors.text}
          />
          {activeFilterCount > 0 && (
            <View style={styles.filterBadge}>
              <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
            </View>
          )}
        </TouchableOpacity>

        {query.trim().length > 0 && (
          <TouchableOpacity
            onPress={handleSearchSubmit}
            style={styles.searchGoBtn}
          >
            <Text style={styles.searchGoText}>Go</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Quick Format & Status Filter Strip */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterStrip}
        contentContainerStyle={styles.filterStripContent}
      >
        {FORMATS.map(([key, label]) => {
          const active = format === key;
          return (
            <TouchableOpacity
              key={key}
              onPress={() => setFormat(key)}
              style={[
                styles.pill,
                {
                  backgroundColor: active ? "#4f46e5" : colors.surface,
                  borderColor: active ? "#6366f1" : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.pillText,
                  { color: active ? "#ffffff" : colors.text },
                ]}
              >
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}

        <View
          style={[styles.stripDivider, { backgroundColor: colors.border }]}
        />

        {STATUSES.filter(([k]) => k !== "all").map(([key, label]) => {
          const active = status === key;
          return (
            <TouchableOpacity
              key={key}
              onPress={() => setStatus(active ? "all" : key)}
              style={[
                styles.pill,
                {
                  backgroundColor: active ? "#059669" : colors.surface,
                  borderColor: active ? "#10b981" : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.pillText,
                  { color: active ? "#ffffff" : colors.text },
                ]}
              >
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {error ? (
        <View style={styles.center}>
          <AlertCircle size={32} color="#f87171" />
          <Text style={[styles.errorTitle, { color: colors.text }]}>
            Could not load catalog
          </Text>
          <Text style={[styles.errorSub, { color: colors.textMuted }]}>
            {error}
          </Text>
          <TouchableOpacity onPress={handleReset} style={styles.retryBtn}>
            <RotateCcw size={15} color="#ffffff" />
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : loading && items.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#6366f1" />
          <Text style={[styles.loadingText, { color: colors.textMuted }]}>
            Loading unified catalog...
          </Text>
        </View>
      ) : items.length === 0 ? (
        <View style={styles.center}>
          <Search size={32} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            No titles found
          </Text>
          <Text style={[styles.errorSub, { color: colors.textMuted }]}>
            Try adjusting your status or format filters.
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
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
          removeClippedSubviews
          keyExtractor={(item) => `${item.sourceId}:${item.id}`}
          contentContainerStyle={styles.grid}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() =>
                void load(
                  mode,
                  format,
                  status,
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
                status,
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

      {/* Filter Bottom Sheet Modal */}
      <Modal
        visible={filterOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setFilterOpen(false)}
          style={styles.sheetBackdrop}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={[
              styles.sheetBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>
                Catalog Filters
              </Text>
              <TouchableOpacity onPress={handleReset}>
                <Text style={styles.resetLink}>Reset All</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.sheetLabel, { color: colors.textMuted }]}>
              Format
            </Text>
            <View style={styles.sheetWrap}>
              {FORMATS.map(([key, label]) => {
                const active = format === key;
                return (
                  <TouchableOpacity
                    key={key}
                    onPress={() => setFormat(key)}
                    style={[
                      styles.sheetChip,
                      {
                        backgroundColor: active ? "#4f46e5" : colors.bg,
                        borderColor: active ? "#6366f1" : colors.border,
                      },
                    ]}
                  >
                    {active && <Check size={12} color="#ffffff" />}
                    <Text
                      style={[
                        styles.sheetChipText,
                        { color: active ? "#ffffff" : colors.text },
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.sheetLabel, { color: colors.textMuted }]}>
              Publication Status
            </Text>
            <View style={styles.sheetWrap}>
              {STATUSES.map(([key, label]) => {
                const active = status === key;
                return (
                  <TouchableOpacity
                    key={key}
                    onPress={() => setStatus(key)}
                    style={[
                      styles.sheetChip,
                      {
                        backgroundColor: active ? "#059669" : colors.bg,
                        borderColor: active ? "#10b981" : colors.border,
                      },
                    ]}
                  >
                    {active && <Check size={12} color="#ffffff" />}
                    <Text
                      style={[
                        styles.sheetChipText,
                        { color: active ? "#ffffff" : colors.text },
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              onPress={() => setFilterOpen(false)}
              style={styles.applyBtn}
            >
              <Text style={styles.applyBtnText}>Apply Filters</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontSize: 22, fontWeight: "700" },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconSquare: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  modeToggle: {
    flexDirection: "row",
    borderRadius: 11,
    padding: 3,
    borderWidth: 1,
  },
  modeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  modeBtnActive: { backgroundColor: "#4f46e5" },
  modeText: { fontSize: 12, fontWeight: "600" },
  modeTextActive: { color: "#ffffff" },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    gap: 8,
    marginBottom: 10,
  },
  searchWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 0 },
  filterBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  filterBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: "#10b981",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  filterBadgeText: { color: "#ffffff", fontSize: 10, fontWeight: "800" },
  searchGoBtn: {
    backgroundColor: "#4f46e5",
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  searchGoText: { color: "#ffffff", fontSize: 13, fontWeight: "700" },
  filterStrip: { flexGrow: 0, flexShrink: 0, marginBottom: 10 },
  filterStripContent: {
    paddingHorizontal: 14,
    paddingVertical: 2,
    gap: 8,
    alignItems: "center",
  },
  pill: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pillText: { fontSize: 12, fontWeight: "600", includeFontPadding: false },
  stripDivider: { width: 1, height: 18, marginHorizontal: 2 },
  grid: { paddingHorizontal: 10, paddingTop: 4, paddingBottom: 24 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 24,
  },
  loadingText: { fontSize: 13 },
  errorTitle: { fontSize: 15, fontWeight: "700", marginTop: 4 },
  emptyTitle: { fontSize: 15, fontWeight: "700", marginTop: 4 },
  errorSub: { fontSize: 12, textAlign: "center" },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#4f46e5",
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
    marginTop: 6,
  },
  retryText: { color: "#ffffff", fontSize: 13, fontWeight: "600" },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheetBox: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 18,
    paddingBottom: 28,
    gap: 12,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#71717a",
    alignSelf: "center",
    opacity: 0.5,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sheetTitle: { fontSize: 17, fontWeight: "700" },
  resetLink: { color: "#818cf8", fontSize: 13, fontWeight: "600" },
  sheetLabel: { fontSize: 12, fontWeight: "700", marginTop: 2 },
  sheetWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  sheetChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  sheetChipText: { fontSize: 12, fontWeight: "600" },
  applyBtn: {
    marginTop: 6,
    backgroundColor: "#4f46e5",
    height: 46,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  applyBtnText: { color: "#ffffff", fontSize: 14, fontWeight: "700" },
});