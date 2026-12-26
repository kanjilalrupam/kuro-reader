import React, { useMemo, useRef, useState } from "react";
import {
  Dimensions,
  Image,
  Modal,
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
  Search,
  Trash2,
  X,
} from "lucide-react-native";
import { TopBarAvatar } from "../components/TopBarAvatar";
import { applyCachedAniList, enrichWithAniList, hydrateAniListCache } from "../sources/anilist";
import { useHistory, useLibrary } from "../storage/store";
import { useTheme } from "../theme";
import type { Chapter, LibraryCategory, LibraryEntry, MangaItem } from "../types";

const SHELVES: Array<{ key: "All" | LibraryCategory; label: string }> = [
  { key: "All", label: "All" },
  { key: "Reading", label: "Reading" },
  { key: "Plan to Read", label: "Planned" },
  { key: "Completed", label: "Done" },
  { key: "On Hold", label: "On Hold" },
];

const SCREEN_W = Dimensions.get("window").width;
const COL3_W = Math.floor((SCREEN_W - 32 - 24) / 3);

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

  const [category, setCategory] = useState<"All" | LibraryCategory>("All");
  const [sortBy, setSortBy] = useState<"recent" | "title">("recent");
  const [searchOpen, setSearchOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [enrichedMap, setEnrichedMap] = useState<Record<string, MangaItem>>({});
  const [actionEntry, setActionEntry] = useState<LibraryEntry | null>(null);
  const [undoEntry, setUndoEntry] = useState<LibraryEntry | null>(null);

  const scrollRef = useRef<React.ElementRef<typeof ScrollView> | null>(null);

  React.useEffect(() => {
    if (scrollToTopTick) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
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

  const latestHistory = historyItems[0] ?? null;
  const continueProgress =
    latestHistory && latestHistory.totalPages > 0
      ? Math.min(1, latestHistory.page / latestHistory.totalPages)
      : 0;

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Bar */}
        <View style={styles.topBar}>
          <Text style={[styles.title, { color: colors.text }]}>Library</Text>
          <View style={styles.topActions}>
            <TouchableOpacity
              onPress={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setFilter("");
              }}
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
                onPress={() => setCategory(key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.accent : colors.surface,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? colors.textOnAccent : colors.textSecondary },
                  ]}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Continue Card */}
        {latestHistory && (
          <View
            style={[
              styles.continueCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {latestHistory.coverUrl ? (
              <Image
                source={{
                  uri: latestHistory.coverUrl,
                  headers: latestHistory.coverHeaders,
                }}
                style={styles.continueCover}
              />
            ) : (
              <View
                style={[
                  styles.continueCover,
                  { backgroundColor: colors.surfaceAlt },
                ]}
              />
            )}
            <View style={styles.continueBody}>
              <Text
                numberOfLines={1}
                style={[styles.continueTitle, { color: colors.text }]}
              >
                {latestHistory.mangaTitle}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.continueSub, { color: colors.textSecondary }]}
              >
                {latestHistory.chapterTitle}, page {latestHistory.page} of{" "}
                {latestHistory.totalPages}
              </Text>
              <View
                style={[
                  styles.progressTrack,
                  { backgroundColor: colors.surfaceAlt },
                ]}
              >
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: colors.accent,
                      width: `${Math.round(continueProgress * 100)}%`,
                    },
                  ]}
                />
              </View>
              <TouchableOpacity
                onPress={() =>
                  onOpenReader(
                    {
                      id: latestHistory.mangaId,
                      sourceId: latestHistory.sourceId,
                      title: latestHistory.mangaTitle,
                      coverUrl: latestHistory.coverUrl,
                      coverHeaders: latestHistory.coverHeaders,
                    },
                    {
                      id: latestHistory.chapterId,
                      mangaId: latestHistory.mangaId,
                      sourceId: latestHistory.sourceId,
                      title: latestHistory.chapterTitle,
                      chapterNumber: null,
                      lang: "en",
                    }
                  )
                }
                style={[styles.resumeBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={[styles.resumeBtnText, { color: colors.textOnAccent }]}>
                  Resume
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Count + Sort Row */}
        <View style={styles.metaBar}>
          <Text style={[styles.countText, { color: colors.textSecondary }]}>
            {filtered.length} {filtered.length === 1 ? "series" : "series"}
          </Text>
          <TouchableOpacity
            onPress={() =>
              setSortBy((prev) => (prev === "recent" ? "title" : "recent"))
            }
            style={styles.sortBtn}
          >
            <ArrowUpDown size={13} color={colors.textSecondary} />
            <Text style={[styles.sortText, { color: colors.textSecondary }]}>
              Sort: {sortBy === "recent" ? "Recent" : "Title"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Empty State or 3-Column Grid */}
        {filtered.length === 0 ? (
          <View
            style={[
              styles.emptyBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <BookOpen size={28} color={colors.textMuted} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              Your shelf is empty.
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
        ) : (
          <View style={styles.grid}>
            {filtered.map((entry) => {
              const unread = Math.max(0, entry.readChapterIds.length > 0 ? 0 : 0);
              return (
                <TouchableOpacity
                  key={`${entry.manga.sourceId}:${entry.manga.id}`}
                  activeOpacity={0.82}
                  onPress={() => onOpenManga(entry.manga)}
                  onLongPress={() => setActionEntry(entry)}
                  style={styles.gridItem}
                >
                  <View
                    style={[
                      styles.coverWrap,
                      { backgroundColor: colors.surfaceAlt },
                    ]}
                  >
                    {entry.manga.coverUrl ? (
                      <Image
                        source={{
                          uri: entry.manga.coverUrl,
                          headers: entry.manga.coverHeaders,
                        }}
                        style={styles.cover}
                        resizeMode="cover"
                      />
                    ) : null}
                    {unread > 0 && (
                      <View
                        style={[
                          styles.unreadBadge,
                          { backgroundColor: colors.accent },
                        ]}
                      >
                        <Text
                          style={[
                            styles.unreadText,
                            { color: colors.textOnAccent },
                          ]}
                        >
                          {unread}
                        </Text>
                      </View>
                    )}
                    {entry.lastReadChapterTitle && (
                      <View style={styles.cardBarTrack}>
                        <View
                          style={[
                            styles.cardBarFill,
                            { backgroundColor: colors.accent, width: "55%" },
                          ]}
                        />
                      </View>
                    )}
                  </View>
                  <Text
                    numberOfLines={2}
                    style={[styles.cardTitle, { color: colors.text }]}
                  >
                    {entry.manga.title}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>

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
  title: { fontSize: 22, fontWeight: "700" },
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
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: 14 },
  chipRow: { paddingHorizontal: 16, gap: 8, paddingBottom: 14 },
  chip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: { fontSize: 13, fontWeight: "600", includeFontPadding: false },
  continueCard: {
    flexDirection: "row",
    gap: 14,
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  continueCover: { width: 68, height: 102, borderRadius: 8 },
  continueBody: { flex: 1, justifyContent: "space-between", gap: 6 },
  continueTitle: { fontSize: 16, fontWeight: "700" },
  continueSub: { fontSize: 12 },
  progressTrack: { height: 4, borderRadius: 999, overflow: "hidden" },
  progressFill: { height: 4, borderRadius: 999 },
  resumeBtn: {
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  resumeBtnText: { fontSize: 14, fontWeight: "700" },
  metaBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  countText: { fontSize: 13, fontWeight: "600" },
  sortBtn: { flexDirection: "row", alignItems: "center", gap: 5 },
  sortText: { fontSize: 12, fontWeight: "600" },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 16,
    gap: 12,
  },
  gridItem: { width: COL3_W, gap: 6 },
  coverWrap: {
    width: COL3_W,
    aspectRatio: 2 / 3,
    borderRadius: 8,
    overflow: "hidden",
    position: "relative",
  },
  cover: { width: "100%", height: "100%" },
  unreadBadge: {
    position: "absolute",
    top: 6,
    right: 6,
    minWidth: 20,
    height: 20,
    borderRadius: 6,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadText: { fontSize: 11, fontWeight: "700" },
  cardBarTrack: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  cardBarFill: { height: 3 },
  cardTitle: { fontSize: 12, fontWeight: "600", lineHeight: 16 },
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
    height: 44,
    borderRadius: 10,
  },
  ctaText: { fontSize: 13, fontWeight: "700" },
  ctaBtnAlt: {
    paddingHorizontal: 14,
    height: 44,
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
    borderRadius: 12,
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
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 4,
  },
});