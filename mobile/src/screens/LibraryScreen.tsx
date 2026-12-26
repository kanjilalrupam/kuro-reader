import { Image } from "expo-image";
import Svg, { Circle } from "react-native-svg";
import { CoverBackdrop } from "../components/CoverBackdrop";
import React, { useMemo, useRef, useState } from "react";
import {
  useWindowDimensions,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  ArrowUpDown,
  BookOpen,
  Compass,
  FolderInput,
  ArrowRight,
  List,
  LayoutGrid,
  Search,
  Trash2,
  X,
} from "lucide-react-native";
import { TopBarAvatar } from "../components/TopBarAvatar";
import { applyCachedAniList, enrichWithAniList, hydrateAniListCache } from "../sources/anilist";
import { getSeriesWebUrl } from "../sources/unified";
import { useHistory, useLibrary } from "../storage/store";
import { useTheme } from "../theme";
import type { Chapter, HistoryEntry, LibraryCategory, LibraryEntry, MangaItem } from "../types";

function chapterPercent(entry: HistoryEntry) {
  if (entry.totalPages <= 0 || entry.page <= 0) return 0;
  if (entry.page >= entry.totalPages) return 100;
  return Math.min(99, Math.max(1, Math.round(entry.page * 100 / entry.totalPages)));
}

const ProgressRing = React.memo(function ProgressRing({ percent, compact }: { percent: number; compact: boolean }) {
  const size = compact ? 32 : 39;
  const length = 2 * Math.PI * 18;
  return (
    <View pointerEvents="none" style={[styles.ring, {
      width: size, height: size, right: compact ? 3 : 6, bottom: compact ? 3 : 6,
    }]}>
      <Svg width={size} height={size} viewBox="0 0 40 40" style={StyleSheet.absoluteFill}>
        <Circle cx={20} cy={20} r={18} fill="#080A15" fillOpacity={0.87}
          stroke="#FFFFFF55" strokeWidth={3} />
        <Circle cx={20} cy={20} r={18} fill="none" stroke="#71E6FF" strokeWidth={3.2}
          strokeLinecap="round" strokeDasharray={[length, length]}
          strokeDashoffset={length * (1 - percent / 100)} transform="rotate(-90 20 20)" />
      </Svg>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.ringLabel, { fontSize: compact ? 9 : 10.5 }]}>
        {percent}%
      </Text>
    </View>
  );
});

const SHELVES: Array<{ key: "All" | LibraryCategory; label: string }> = [
  { key: "All", label: "All" },
  { key: "Reading", label: "Reading" },
  { key: "Plan to Read", label: "Planned" },
  { key: "Completed", label: "Done" },
  { key: "On Hold", label: "On Hold" },
];

interface Props {
  onOpenManga: (manga: MangaItem) => void;
  onOpenReader: (manga: MangaItem, chapter: Chapter) => void;
  onGoBrowse: () => void;
  onOpenAccount: () => void;
  scrollToTopTick?: number;
}

export function LibraryScreen({
  onOpenManga,
  onOpenReader,
  onGoBrowse,
  onOpenAccount,
  scrollToTopTick,
}: Props) {
  const { list, addOrUpdateManga, removeManga } = useLibrary();
  const { items: historyItems } = useHistory();
  const { colors } = useTheme();

  const { width } = useWindowDimensions();
  const columns = Math.max(2, Math.floor((width - 20) / 113));
  const coverWidth = Math.floor((width - 32 - (columns - 1) * 12) / columns);
  const [compact, setCompact] = useState(false);
  const [category, setCategory] = useState<"All" | LibraryCategory>("All");
  const [sortBy, setSortBy] = useState<"recent" | "title">("recent");
  const [searchOpen, setSearchOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [enrichedMap, setEnrichedMap] = useState<Record<string, MangaItem>>({});
  const [actionEntry, setActionEntry] = useState<LibraryEntry | null>(null);
  const [undoEntry, setUndoEntry] = useState<LibraryEntry | null>(null);

  const scrollRef = useRef<FlatList<LibraryEntry[]> | null>(null);

  React.useEffect(() => {
    if (scrollToTopTick) {
      scrollRef.current?.scrollToOffset({ offset: 0, animated: true });
    }
  }, [scrollToTopTick]);

  React.useEffect(() => {
    let active = true;
    void hydrateAniListCache().then(() => {
      if (!active) return;
      const need = list.map((e) => e.manga).filter((m) => m.sourceId !== "anilist");
      if (need.length === 0) return;
      void enrichWithAniList(need, 48).then((res) => {
        if (!active) return;
        setEnrichedMap((prev) => {
          const next = { ...prev };
          for (const m of res) next[`${m.sourceId}:${m.id}`] = m;
          return next;
        });
      });
    });
    return () => {
      active = false;
    };
  }, [list]);

  const filtered = useMemo(() => {
    const mapped = list
      .map((entry) => {
        if (entry.manga.sourceId === "anilist") return entry;
        const enriched =
          enrichedMap[`${entry.manga.sourceId}:${entry.manga.id}`] ??
          applyCachedAniList([entry.manga])[0];
        return enriched ? { ...entry, manga: enriched } : entry;
      })
      .filter((entry) => {
        if (category !== "All" && entry.category !== category) return false;
        if (
          filter.trim() &&
          !entry.manga.title.toLowerCase().includes(filter.trim().toLowerCase())
        ) {
          return false;
        }
        return true;
      });

    if (sortBy === "title") {
      mapped.sort((a, b) => a.manga.title.localeCompare(b.manga.title));
    } else {
      mapped.sort(
        (a, b) => (b.lastReadAt ?? b.addedAt) - (a.lastReadAt ?? a.addedAt)
      );
    }
    return mapped;
  }, [list, enrichedMap, category, filter, sortBy]);

  const rows = useMemo(() => {
    const size = compact ? 1 : columns;
    const result: LibraryEntry[][] = [];
    for (let i = 0; i < filtered.length; i += size) result.push(filtered.slice(i, i + size));
    return result;
  }, [filtered, compact, columns]);

  const recent = useMemo(() => {
    const map = new Map<string, typeof historyItems[number]>();
    for (const item of historyItems) {
      const key = item.sourceId + ":" + item.mangaId;
      if (!map.has(key)) map.set(key, item);
    }
    return map;
  }, [historyItems]);
  const latestHistory = !searchOpen && category === "All" ? historyItems[0] : null;
  const currentManga = latestHistory && (filtered.find(({ manga }) =>
    manga.sourceId === latestHistory.sourceId && manga.id === latestHistory.mangaId
  )?.manga ?? {
    id: latestHistory.mangaId,
    sourceId: latestHistory.sourceId,
    title: latestHistory.mangaTitle,
    coverUrl: latestHistory.coverUrl,
    coverHeaders: latestHistory.coverHeaders,
  });

  function openDetails(manga: MangaItem) {
    onOpenManga({ ...manga, webUrl: manga.webUrl || getSeriesWebUrl(manga.sourceId, manga.id) });
  }

  function resume(manga: MangaItem, saved: HistoryEntry) {
    onOpenReader(manga, {
      id: saved.chapterId,
      mangaId: saved.mangaId,
      sourceId: saved.sourceId,
      title: saved.chapterTitle,
      chapterNumber: null,
      lang: "en",
    });
  }

  return (
    <View style={styles.container}>
      <FlatList
        ref={scrollRef}
        data={rows}
        keyExtractor={([first]) => first.manga.sourceId + ":" + first.manga.id}
        initialNumToRender={5}
        maxToRenderPerBatch={4}
        windowSize={5}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={<>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <Text style={[styles.title, { color: colors.text }]}>Library</Text>
          <View style={styles.topActions}>
            <TouchableOpacity
              onPress={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setFilter("");
              }}
              hitSlop={5}
              accessibilityLabel="Search library"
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

        {searchOpen && (
          <View
            style={[
              styles.searchWrap,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Search size={15} color={colors.textMuted} />
            <TextInput
              value={filter}
              onChangeText={setFilter}
              autoFocus
              placeholder="Filter your shelf..."
              placeholderTextColor={colors.textMuted}
              style={[styles.searchInput, { color: colors.text }]}
            />
          </View>
        )}

        {/* Continue Card */}
        {latestHistory && currentManga && (
          <Pressable
            accessible={false}
            onPress={() => resume(currentManga, latestHistory)}
            style={({ pressed }) => [styles.continueCard, pressed && { opacity: 0.88 }]}
          >
            <CoverBackdrop uri={currentManga.coverUrl} headers={currentManga.coverHeaders} />
            {currentManga.coverUrl ? (
              <Image
                source={{
                  uri: currentManga.coverUrl,
                  headers: currentManga.coverHeaders,
                }}
                pointerEvents="none"
                cachePolicy="memory-disk"
                style={styles.continueCover}
              />
            ) : (
              <View pointerEvents="none"
                style={[
                  styles.continueCover,
                  { backgroundColor: colors.surfaceAlt },
                ]}
              />
            )}
            <View pointerEvents="box-none" style={styles.continueBody}>
              <View pointerEvents="none" style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <BookOpen size={15} color="#D4C6FF" />
                <Text style={styles.eyebrow}>CONTINUE READING</Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={"View details for " + currentManga.title}
                onPress={() => openDetails(currentManga)}
              >
                <Text numberOfLines={2} style={styles.continueTitle}>{currentManga.title}</Text>
              </TouchableOpacity>
              <View pointerEvents="none" style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 5 }}>
                <Text numberOfLines={1} style={[styles.continueSub, { flexShrink: 1 }]}>{latestHistory.chapterTitle}</Text>
                <Text style={styles.continueSub}>· Page {latestHistory.page} of {latestHistory.totalPages}</Text>
              </View>
              <View pointerEvents="none" style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: "#C7B6FF",
                      width: `${chapterPercent(latestHistory)}%`,
                    },
                  ]}
                />
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Resume ${currentManga.title}, ${latestHistory.chapterTitle}, page ${latestHistory.page}`}
                onPress={() => resume(currentManga, latestHistory)}
                style={styles.resumeBtn}
              >
                <Text style={styles.resumeBtnText}>
                  Resume
                </Text>
                <ArrowRight size={18} color="#211738" />
              </TouchableOpacity>
            </View>
          </Pressable>
        )}

        {/* Shelf Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={styles.chipRow}
        >
          {SHELVES.map(({ key, label }) => {
            const active = category === key;
            return (
              <TouchableOpacity
                key={key}
                hitSlop={{ top: 5, bottom: 5 }}
                accessibilityState={{ selected: active }}
                onPress={() => setCategory(key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.text : colors.surface,
                    borderColor: active ? colors.text : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? colors.bg : colors.textSecondary },
                  ]}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Count + Sort Row */}
        <View style={styles.metaBar}>
          <Text style={[styles.countText, { color: colors.text }]}>
            {filtered.length} series
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
          <TouchableOpacity
            onPress={() =>
              setSortBy((prev) => (prev === "recent" ? "title" : "recent"))
            }
            style={styles.sortBtn}
          >
            <ArrowUpDown size={13} color={colors.textSecondary} />
            <Text style={[styles.sortText, { color: colors.textSecondary }]}>
              {sortBy === "recent" ? "Recent" : "Title"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.viewBtn} accessibilityLabel={compact ? "Grid view" : "List view"} onPress={() => setCompact(!compact)}>
            {compact ? <LayoutGrid size={19} color={colors.text} /> : <List size={21} color={colors.text} />}
          </TouchableOpacity>
          </View>
        </View>

        </>}
        ListEmptyComponent={
          <View
            style={[
              styles.emptyBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <BookOpen size={28} color={colors.textMuted} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {filter ? "No matching series" : "Your shelf is empty"}
            </Text>
            <View style={styles.emptyActions}>
              <TouchableOpacity
                onPress={onGoBrowse}
                style={[styles.ctaBtn, { backgroundColor: colors.accent }]}
              >
                <Compass size={15} color={colors.textOnAccent} />
                <Text style={[styles.ctaText, { color: colors.textOnAccent }]}>
                  Browse series
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={onOpenAccount}
                style={[
                  styles.ctaBtnAlt,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.ctaTextAlt, { color: colors.text }]}>
                  Import from AniList or CSV
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        }
        renderItem={({ item: row }) => (
          <View style={styles.grid}>
            {row.map((entry) => {
              const saved = recent.get(entry.manga.sourceId + ":" + entry.manga.id);
              const percent = saved ? chapterPercent(saved) : 0;
              return (
                <View
                  key={`${entry.manga.sourceId}:${entry.manga.id}`}
                  style={compact ? styles.listItem : [styles.gridItem, { width: coverWidth }]}
                >
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={saved ? `Resume ${entry.manga.title}, ${saved.chapterTitle}, page ${saved.page}, ${percent}%` : entry.manga.title}
                    activeOpacity={0.82}
                    onPress={() => saved ? resume(entry.manga, saved) : openDetails(entry.manga)}
                    onLongPress={() => setActionEntry(entry)}
                  >
                  <View
                    style={[
                      styles.coverWrap,
                      { width: compact ? 62 : coverWidth, backgroundColor: entry.manga.coverUrl ? undefined : colors.surfaceAlt },
                    ]}
                  >
                    {entry.manga.coverUrl ? (
                      <Image
                        source={{
                          uri: entry.manga.coverUrl,
                          headers: entry.manga.coverHeaders,
                        }}
                        style={styles.cover}
                        cachePolicy="memory-disk"
                      />
                    ) : null}
                    {percent > 0 && <ProgressRing percent={percent} compact={compact} />}
                  </View>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={"View details for " + entry.manga.title}
                    onPress={() => openDetails(entry.manga)}
                    onLongPress={() => setActionEntry(entry)}
                    hitSlop={{ top: 4, bottom: 6 }}
                    style={{ flexShrink: 1, gap: 5 }}
                  >
                    <Text numberOfLines={2} style={[styles.cardTitle, { color: colors.text }]}>
                      {entry.manga.title}
                    </Text>
                    {compact && <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                      {saved ? `${saved.chapterTitle} · Page ${saved.page} of ${saved.totalPages}` : entry.category}
                    </Text>}
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}
      />

      {/* Undo Snackbar */}
      {undoEntry && (
        <View
          style={[
            styles.snackbar,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text numberOfLines={1} style={[styles.snackText, { color: colors.text }]}>
            Removed {undoEntry.manga.title}
          </Text>
          <TouchableOpacity
            onPress={() => {
              void addOrUpdateManga(undoEntry.manga, undoEntry.category);
              setUndoEntry(null);
            }}
          >
            <Text style={[styles.undoText, { color: colors.accent }]}>Undo</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Long-Press Action Sheet */}
      <Modal
        visible={actionEntry !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setActionEntry(null)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setActionEntry(null)}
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
            <Text numberOfLines={1} style={[styles.sheetTitle, { color: colors.text }]}>
              {actionEntry?.manga.title}
            </Text>
            <Text style={[styles.sheetSub, { color: colors.textSecondary }]}>
              Move shelf
            </Text>
            <View style={styles.shelfRow}>
              {(["Reading", "Plan to Read", "Completed", "On Hold"] as LibraryCategory[]).map(
                (cat) => (
                  <TouchableOpacity
                    key={cat}
                    onPress={() => {
                      if (actionEntry) {
                        void addOrUpdateManga(actionEntry.manga, cat);
                      }
                      setActionEntry(null);
                    }}
                    style={[
                      styles.shelfPill,
                      {
                        backgroundColor:
                          actionEntry?.category === cat
                            ? colors.accent
                            : colors.surfaceAlt,
                      },
                    ]}
                  >
                    <FolderInput
                      size={12}
                      color={
                        actionEntry?.category === cat
                          ? colors.textOnAccent
                          : colors.text
                      }
                    />
                    <Text
                      style={{
                        color:
                          actionEntry?.category === cat
                            ? colors.textOnAccent
                            : colors.text,
                        fontSize: 12,
                        fontWeight: "600",
                      }}
                    >
                      {cat}
                    </Text>
                  </TouchableOpacity>
                )
              )}
            </View>
            <TouchableOpacity
              onPress={() => {
                if (actionEntry) {
                  const removed = actionEntry;
                  void removeManga(removed.manga.sourceId, removed.manga.id);
                  setUndoEntry(removed);
                  setTimeout(() => setUndoEntry(null), 4500);
                }
                setActionEntry(null);
              }}
              style={[
                styles.removeSheetBtn,
                { borderColor: colors.border, backgroundColor: colors.bg },
              ]}
            >
              <Trash2 size={16} color="#f87171" />
              <Text style={{ color: "#f87171", fontSize: 14, fontWeight: "600" }}>
                Remove from library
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
  scrollContent: { paddingBottom: 28 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
  },
  title: { fontSize: 29, letterSpacing: -1, fontWeight: "800" },
  topActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 12,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: 14 },
  chipRow: { paddingHorizontal: 16, gap: 8, paddingBottom: 2 },
  chip: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: { fontSize: 13, fontWeight: "600", includeFontPadding: false },
  continueCard: {
    flexDirection: "row", alignItems: "center", gap: 16,
    marginHorizontal: 16, marginTop: 6, marginBottom: 18,
    padding: 16, borderRadius: 22, overflow: "hidden",
  },
  continueCover: { width: "31%", aspectRatio: 2 / 3, borderRadius: 12 },
  continueBody: { flex: 1, gap: 7 },
  eyebrow: { flexShrink: 1, fontSize: 10, fontWeight: "800", letterSpacing: 1.15, color: "#D4C6FF" },
  continueTitle: { fontSize: 22, fontWeight: "800", letterSpacing: -0.5, color: "#FFFFFF" },
  continueSub: { fontSize: 13, color: "#E4E0F0" },
  progressTrack: { height: 4, borderRadius: 999, backgroundColor: "#ffffff38", marginVertical: 3 },
  progressFill: { height: 4, borderRadius: 999 },
  resumeBtn: {
    minHeight: 48, borderRadius: 14, flexDirection: "row", gap: 9,
    backgroundColor: "#CCBBFF", alignItems: "center", justifyContent: "center", marginTop: 4,
  },
  resumeBtnText: { fontSize: 15, fontWeight: "700", color: "#211738" },
  metaBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 16, paddingRight: 4, marginBottom: 5 },
  countText: { fontSize: 18, fontWeight: "700", letterSpacing: -0.4 },
  sortBtn: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 48, paddingHorizontal: 6 },
  sortText: { fontSize: 13, fontWeight: "600" },
  viewBtn: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  listItem: { width: "100%", flexDirection: "row", gap: 14, alignItems: "center" },
  grid: {
    flexDirection: "row",
    marginBottom: 12,
    paddingHorizontal: 16,
    gap: 12,
  },
  gridItem: { gap: 8, marginBottom: 4 },
  coverWrap: {
    aspectRatio: 2 / 3,
    borderRadius: 12,
    position: "relative",
  },
  cover: { width: "100%", height: "100%", borderRadius: 12 },
  ring: { position: "absolute", alignItems: "center", justifyContent: "center" },
  ringLabel: { color: "#FFFFFF", fontWeight: "800", includeFontPadding: false, maxWidth: "76%" },
  cardTitle: { fontSize: 13, fontWeight: "700", lineHeight: 18 },
  emptyBox: {
    marginHorizontal: 16,
    padding: 24,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    gap: 12,
  },
  emptyTitle: { fontSize: 15, fontWeight: "600" },
  emptyActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 10 },
  ctaBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    height: 48,
    borderRadius: 10,
  },
  ctaText: { fontSize: 13, fontWeight: "700" },
  ctaBtnAlt: {
    paddingHorizontal: 14,
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: "center",
  },
  ctaTextAlt: { fontSize: 13, fontWeight: "600" },
  snackbar: {
    position: "absolute",
    bottom: 14,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  snackText: { fontSize: 13, flex: 1, marginRight: 10 },
  undoText: { fontSize: 13, fontWeight: "700" },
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
  sheetTitle: { fontSize: 17, fontWeight: "700" },
  sheetSub: { fontSize: 12, fontWeight: "600" },
  shelfRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  shelfPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  removeSheetBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 4,
  },
});