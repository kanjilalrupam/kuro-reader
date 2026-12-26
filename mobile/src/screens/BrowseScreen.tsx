import { enrichWithAniList } from "../sources/anilist";
import { CoverBackdrop } from "../components/CoverBackdrop";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  Image,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  AlertCircle,
  Check,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import { MangaCard } from "../components/MangaCard";
import { TopBarAvatar } from "../components/TopBarAvatar";
import { ACTIVE_SOURCES_LIST, browseUnified, type StatusFilter } from "../sources/unified";
import { mangaKey, useLibrary } from "../storage/store";
import { useTheme } from "../theme";
import type { FormatFilter, MangaItem } from "../types";

interface Props {
  onOpenManga: (manga: MangaItem) => void;
  onOpenAccount: () => void;
  scrollToTopTick?: number;
}

const FORMATS: Array<[FormatFilter, string]> = [
  ["all", "All"],
  ["manhwa", "Manhwa"],
  ["manga", "Manga"],
  ["manhua", "Manhua"],
];

const STATUSES: Array<[StatusFilter, string]> = [
  ["all", "All"],
  ["ongoing", "Ongoing"],
  ["completed", "Completed"],
  ["hiatus", "Hiatus"],
];

const GENRES = ["Action", "Fantasy", "Romance", "Drama", "Comedy", "System"];

export function BrowseScreen({
  onOpenManga,
  onOpenAccount,
  scrollToTopTick,
}: Props) {
  const { colors } = useTheme();
  const { entries, addOrUpdateManga } = useLibrary();

  const [mode, setMode] = useState<"popular" | "latest" | "search">("popular");
  const [format, setFormat] = useState<FormatFilter>("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [genre, setGenre] = useState<string | null>(null);
  const [sourceId, setSourceId] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [recentQueries, setRecentQueries] = useState<string[]>([
    "Solo Leveling",
    "Tower of God",
  ]);
  const [items, setItems] = useState<MangaItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);

  const listRef = useRef<FlatList<MangaItem> | null>(null);

  useEffect(() => {
    if (scrollToTopTick) {
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    }
  }, [scrollToTopTick]);

  const requestId = useRef(0);
  const applied = useRef("");
  useEffect(() => () => { requestId.current++; applied.current = ""; }, []);

  const load = useCallback(
    async (
      targetMode: "popular" | "latest" | "search",
      targetFormat: FormatFilter,
      targetStatus: StatusFilter,
      targetSourceId: string,
      targetPage: number,
      targetQuery?: string,
      isRefresh = false
    ) => {
      const id = ++requestId.current;
      setRefreshing(isRefresh);
      setLoading(!isRefresh);
      if (targetPage === 1 && !isRefresh) setItems([]);
      setHasNextPage(false);
      setError(null);
      try {
        const res = await browseUnified({
          mode: targetMode,
          format: targetFormat,
          status: targetStatus,
          sourceId: targetSourceId,
          query: targetQuery,
          page: targetPage,
        }, targetPage === 1 && !isRefresh ? preview => {
          if (requestId.current === id) setItems(preview);
        } : undefined, isRefresh);
        if (requestId.current !== id) return;
        setItems((prev) =>
          targetPage === 1 ? res.items : [...prev, ...res.items]
        );
        setPage(targetPage);
        setHasNextPage(res.hasNextPage);
        // Titles and artwork can improve after cards are already usable.
        void enrichWithAniList(res.items, 48).then(enriched => {
          if (requestId.current !== id) return;
          setItems(prev => targetPage === 1 ? enriched : [...prev.slice(0, prev.length - res.items.length), ...enriched]);
        }).catch(() => {});
      } catch (e) {
        if (requestId.current !== id) return;
        setError(e instanceof Error ? e.message : "Failed to load catalog");
      } finally {
        if (requestId.current === id) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    // Apply all source/format changes together when the sheet closes.
    const key = JSON.stringify([mode, format, status, sourceId]);
    if (filterOpen || applied.current === key) return;
    applied.current = key;
    void load(
      mode,
      format,
      status,
      sourceId,
      1,
      mode === "search" ? query : undefined
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, format, status, sourceId, filterOpen]);

  function handleSearchSubmit(override?: string) {
    const q = (override ?? query).trim();
    if (!q) {
      setMode("popular");
      if (mode === "popular") void load("popular", format, status, sourceId, 1);
      return;
    }
    if (override) setQuery(override);
    setRecentQueries((prev) => [q, ...prev.filter((x) => x !== q)].slice(0, 5));
    setMode("search");
    if (mode === "search") void load("search", format, status, sourceId, 1, q);
  }

  function handleReset() {
    setQuery("");
    setFormat("all");
    setStatus("all");
    setGenre(null);
    setSourceId("all");
    setMode("popular");
    if (mode === "popular" && format === "all" && status === "all" && sourceId === "all") {
      void load("popular", "all", "all", "all", 1);
    }
  }

  const activeFilterCount =
    (format !== "all" ? 1 : 0) +
    (status !== "all" ? 1 : 0) +
    (genre ? 1 : 0) +
    (sourceId !== "all" ? 1 : 0);
  const selectedSourceName =
    sourceId === "all"
      ? null
      : ACTIVE_SOURCES_LIST.find((s) => s.id === sourceId)?.name ?? sourceId;

  const displayedItems = genre
    ? items.filter((it) =>
        (it.tags ?? []).some((t) =>
          t.toLowerCase().includes(genre.toLowerCase())
        )
      )
    : items;

  const spotlight =
    mode !== "search" && displayedItems.length > 0 ? displayedItems[0] : null;
  const gridItems = spotlight ? displayedItems.slice(1) : displayedItems;

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={styles.topBar}>
        <Text style={[styles.title, { color: colors.text }]}>Browse</Text>
        <TopBarAvatar onPress={onOpenAccount} />
      </View>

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
            onSubmitEditing={() => handleSearchSubmit()}
            returnKeyType="search"
            placeholder="Search all sources"
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {query.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setQuery("");
                if (mode === "search") {
                  setMode("popular");
                }
              }}
            >
              <X size={16} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Mode + Source/Group + Filters Row */}
      <View style={styles.controlsRow}>
        <View style={styles.modeGroup}>
          {(["popular", "latest"] as const).map((m) => {
            const active = mode === m;
            return (
              <TouchableOpacity
                key={m}
                onPress={() => setMode(m)}
                style={[
                  styles.modeChip,
                  {
                    backgroundColor: active ? colors.accent : colors.surface,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? colors.textOnAccent : colors.textSecondary,
                    fontSize: 13,
                    fontWeight: "600",
                  }}
                >
                  {m === "popular" ? "Popular" : "Latest"}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          onPress={() => setFilterOpen(true)}
          style={[
            styles.filterPill,
            {
              backgroundColor:
                activeFilterCount > 0 ? colors.accentSoft : colors.surface,
              borderColor:
                activeFilterCount > 0 ? colors.accent : colors.border,
            },
          ]}
        >
          <SlidersHorizontal
            size={14}
            color={activeFilterCount > 0 ? colors.accent : colors.textSecondary}
          />
          <Text
            style={{
              color: activeFilterCount > 0 ? colors.accent : colors.text,
              fontSize: 13,
              fontWeight: "600",
            }}
          >
            Filters{activeFilterCount > 0 ? ` ${activeFilterCount}` : ""}
          </Text>
        </TouchableOpacity>
      </View>

      {selectedSourceName && (
        <View style={{ paddingHorizontal: 16, marginBottom: 10, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TouchableOpacity
            onPress={() => setSourceId("all")}
            style={[styles.filterPill, { backgroundColor: colors.accentSoft, borderColor: colors.accent }]}
          >
            <Text style={{ color: colors.accent, fontSize: 12, fontWeight: "700" }}>
              Source: {selectedSourceName}
            </Text>
            <X size={13} color={colors.accent} />
          </TouchableOpacity>
        </View>
      )}

      {error ? (
        <View style={styles.center}>
          <AlertCircle size={30} color="#f87171" />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            Could not load catalog
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12, textAlign: "center" }}>
            {error}
          </Text>
          <TouchableOpacity
            onPress={handleReset}
            style={[styles.retryBtn, { backgroundColor: colors.accent }]}
          >
            <RotateCcw size={14} color={colors.textOnAccent} />
            <Text style={{ color: colors.textOnAccent, fontWeight: "700", fontSize: 13 }}>
              Retry
            </Text>
          </TouchableOpacity>
        </View>
      ) : loading && displayedItems.length === 0 ? (
        <View style={[styles.skeletonGrid, { flex: 1 }]}>
          {Array.from({ length: 9 }).map((_, idx) => (
            <View
              key={idx}
              style={[
                styles.skeletonCard,
                { backgroundColor: colors.surfaceAlt },
              ]}
            />
          ))}
        </View>
      ) : displayedItems.length === 0 ? (
        <View style={styles.center}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            {query.trim()
              ? `No results for "${query.trim()}"`
              : "No titles match these filters"}
          </Text>
          <View style={styles.recentWrap}>
            {recentQueries.map((rq) => (
              <TouchableOpacity
                key={rq}
                onPress={() => handleSearchSubmit(rq)}
                style={[
                  styles.recentChip,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                  {rq}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity
            onPress={handleReset}
            style={[styles.retryBtn, { backgroundColor: colors.accent }]}
          >
            <Text style={{ color: colors.textOnAccent, fontWeight: "700", fontSize: 13 }}>
              Reset filters
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={gridItems}
          numColumns={3}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
          removeClippedSubviews
          keyExtractor={(item) => `${item.sourceId}:${item.id}`}
          columnWrapperStyle={styles.colWrap}
          contentContainerStyle={styles.grid}
          ListHeaderComponent={
            spotlight ? (
              <TouchableOpacity
                activeOpacity={0.86}
                onPress={() => onOpenManga(spotlight)}
                style={[
                  styles.spotlight,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <CoverBackdrop uri={spotlight.coverUrl} headers={spotlight.coverHeaders} />
                {spotlight.coverUrl ? (
                  <Image
                    source={{
                      uri: spotlight.coverUrl,
                      headers: spotlight.coverHeaders,
                    }}
                    style={styles.spotCover}
                  />
                ) : null}
                <View style={styles.spotMeta}>
                  <Text style={{ color: "#CCBBFF", letterSpacing: 1.6, fontSize: 11, fontWeight: "700" }}>
                    SPOTLIGHT
                  </Text>
                  <Text
                    numberOfLines={2}
                    style={[styles.spotTitle, { color: "#FFFFFF" }]}
                  >
                    {spotlight.title}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{ color: "#E5E1F7", fontSize: 12 }}
                  >
                    {spotlight.author || (spotlight.isWebtoon ? "Manhwa" : "Manga")}
                  </Text>
                  {entries[mangaKey(spotlight.sourceId, spotlight.id)] ? (
                    <Text style={{ color: "#CCBBFF", fontSize: 12, fontWeight: "700" }}>
                      In library
                    </Text>
                  ) : (
                    <TouchableOpacity
                      onPress={() => void addOrUpdateManga(spotlight, "Reading")}
                      style={[styles.addBtn, { backgroundColor: "#CCBBFF" }]}
                    >
                      <Plus size={14} color={"#211738"} />
                      <Text
                        style={{
                          color: "#211738",
                          fontSize: 12,
                          fontWeight: "700",
                        }}
                      >
                        Add to library
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </TouchableOpacity>
            ) : undefined
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() =>
                void load(
                  mode,
                  format,
                  status,
                  sourceId,
                  1,
                  mode === "search" ? query : undefined,
                  true
                )
              }
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (hasNextPage && !loading && !refreshing) {
              void load(
                mode,
                format,
                status,
                sourceId,
                page + 1,
                mode === "search" ? query : undefined
              );
            }
          }}
          ListFooterComponent={
            loading ? (
              <ActivityIndicator
                style={{ marginVertical: 16 }}
                color={colors.accent}
              />
            ) : undefined
          }
          renderItem={({ item }) => {
            const inLib = Boolean(entries[mangaKey(item.sourceId, item.id)]);
            return (
              <MangaCard
                manga={item}
                subtitle={inLib ? "In library" : undefined}
                onPress={() => onOpenManga(item)}
              />
            );
          }}
        />
      )}

      {/* Unified Filter Bottom Sheet */}
      <Modal
        visible={filterOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setFilterOpen(false)}
          style={styles.backdrop}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={[
              styles.sheet,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>
                Filters
              </Text>
              <TouchableOpacity onPress={handleReset}>
                <Text style={{ color: colors.accent, fontSize: 13, fontWeight: "600" }}>
                  Reset
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.sheetLabel, { color: colors.textSecondary }]}>
              Type
            </Text>
            <View style={styles.wrap}>
              {FORMATS.map(([k, label]) => {
                const active = format === k;
                return (
                  <TouchableOpacity
                    key={k}
                    onPress={() => setFormat(k)}
                    style={[
                      styles.sheetChip,
                      {
                        backgroundColor: active ? colors.accent : colors.bg,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    {active && <Check size={12} color={colors.textOnAccent} />}
                    <Text
                      style={{
                        color: active ? colors.textOnAccent : colors.text,
                        fontSize: 13,
                        fontWeight: "600",
                      }}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.sheetLabel, { color: colors.textSecondary }]}>
              Status
            </Text>
            <View style={styles.wrap}>
              {STATUSES.map(([k, label]) => {
                const active = status === k;
                return (
                  <TouchableOpacity
                    key={k}
                    onPress={() => setStatus(k)}
                    style={[
                      styles.sheetChip,
                      {
                        backgroundColor: active ? colors.accent : colors.bg,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    {active && <Check size={12} color={colors.textOnAccent} />}
                    <Text
                      style={{
                        color: active ? colors.textOnAccent : colors.text,
                        fontSize: 13,
                        fontWeight: "600",
                      }}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.sheetLabel, { color: colors.textSecondary }]}>
              Genre
            </Text>
            <View style={styles.wrap}>
              {GENRES.map((g) => {
                const active = genre === g;
                return (
                  <TouchableOpacity
                    key={g}
                    onPress={() => setGenre(active ? null : g)}
                    style={[
                      styles.sheetChip,
                      {
                        backgroundColor: active ? colors.accent : colors.bg,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? colors.textOnAccent : colors.text,
                        fontSize: 13,
                        fontWeight: "600",
                      }}
                    >
                      {g}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.sheetLabel, { color: colors.textSecondary }]}>
              Source / Scanlation Group
            </Text>
            <ScrollView style={{ maxHeight: 150 }} contentContainerStyle={styles.wrap}>
              <TouchableOpacity
                onPress={() => setSourceId("all")}
                style={[
                  styles.sheetChip,
                  {
                    backgroundColor: sourceId === "all" ? colors.accent : colors.bg,
                    borderColor: sourceId === "all" ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: sourceId === "all" ? colors.textOnAccent : colors.text,
                    fontSize: 12,
                    fontWeight: "600",
                  }}
                >
                  All Sources
                </Text>
              </TouchableOpacity>
              {ACTIVE_SOURCES_LIST.map((src) => {
                const active = sourceId === src.id;
                return (
                  <TouchableOpacity
                    key={src.id}
                    onPress={() => setSourceId(src.id)}
                    style={[
                      styles.sheetChip,
                      {
                        backgroundColor: active ? colors.accent : colors.bg,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? colors.textOnAccent : colors.text,
                        fontSize: 12,
                        fontWeight: "600",
                      }}
                    >
                      {src.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              onPress={() => setFilterOpen(false)}
              style={[styles.applyBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={{ color: colors.textOnAccent, fontSize: 14, fontWeight: "700" }}>
                Show results
              </Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
  },
  title: { fontSize: 29, letterSpacing: -1, fontWeight: "800" },
  searchRow: { paddingHorizontal: 16, marginBottom: 10 },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 48,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: 14 },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  modeGroup: { flexDirection: "row", gap: 6 },
  modeChip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: "center",
  },
  filterPill: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  spotlight: {
    flexDirection: "row",
    gap: 16,
    padding: 16,
    borderRadius: 22,
    overflow: "hidden",
    marginBottom: 16,
  },
  spotCover: { width: "31%", aspectRatio: 2 / 3, borderRadius: 12 },
  spotMeta: { flex: 1, justifyContent: "space-between", gap: 4 },
  spotTitle: { fontSize: 22, fontWeight: "800", letterSpacing: -0.5 },
  addBtn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    minHeight: 46,
    borderRadius: 14,
  },
  grid: { paddingHorizontal: 16, paddingBottom: 28 },
  colWrap: { gap: 12 },
  skeletonGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 16,
    gap: 12,
  },
  skeletonCard: { width: "30.8%", aspectRatio: 2 / 3, borderRadius: 8 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 24,
  },
  emptyTitle: { fontSize: 15, fontWeight: "700", textAlign: "center" },
  recentWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" },
  recentChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    height: 42,
    borderRadius: 10,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 18,
    paddingBottom: 28,
    gap: 12,
  },
  handle: { width: 38, height: 4, borderRadius: 2, alignSelf: "center" },
  sheetHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sheetTitle: { fontSize: 18, fontWeight: "700" },
  sheetLabel: { fontSize: 12, fontWeight: "700" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  sheetChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  applyBtn: {
    marginTop: 6,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
});