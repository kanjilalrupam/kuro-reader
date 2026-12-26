import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Dimensions,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  BookMarked,
  ChevronRight,
  Compass,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from "lucide-react-native";
import { applyCachedAniList, enrichWithAniList, hydrateAniListCache } from "../sources/anilist";
import { browseUnified } from "../sources/unified";
import { useLibrary } from "../storage/store";
import { useTheme } from "../theme";
import type { LibraryCategory, MangaItem } from "../types";

const CATEGORIES: Array<"All" | LibraryCategory> = [
  "All",
  "Reading",
  "Plan to Read",
  "Completed",
  "On Hold",
  "Dropped",
];

let cachedPopular: MangaItem[] = [];
const SCREEN_W = Dimensions.get("window").width;
const COL2_WIDTH = Math.floor((SCREEN_W - 40) / 2);

interface Props {
  onOpenManga: (manga: MangaItem) => void;
  onGoBrowse: () => void;
}

function EditorialCard({
  manga,
  leftMeta,
  rightMeta,
  topBadge,
  onPress,
  onQuickAdd,
  onRemove,
  isSaved,
}: {
  manga: MangaItem;
  leftMeta: string;
  rightMeta?: string;
  topBadge?: string;
  onPress: () => void;
  onQuickAdd?: () => void;
  onRemove?: () => void;
  isSaved?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      style={styles.card}
    >
      <View style={styles.coverWrap}>
        {manga.coverUrl ? (
          <Image
            source={{ uri: manga.coverUrl, headers: manga.coverHeaders }}
            style={styles.cover}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.noCover}>
            <Text style={styles.noCoverText}>No Cover</Text>
          </View>
        )}

        {topBadge && (
          <View style={styles.rankPill}>
            <Text style={styles.rankText}>{topBadge}</Text>
          </View>
        )}

        {onQuickAdd && !isSaved && (
          <TouchableOpacity
            onPress={onQuickAdd}
            style={styles.plusBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Plus size={14} color="#ffffff" />
          </TouchableOpacity>
        )}

        {onRemove && (
          <TouchableOpacity
            onPress={onRemove}
            style={styles.removeBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Trash2 size={13} color="#fca5a5" />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.metaRow}>
        <Text numberOfLines={1} style={styles.leftMeta}>
          {leftMeta}
        </Text>
        {rightMeta && (
          <Text numberOfLines={1} style={styles.rightMeta}>
            {rightMeta}
          </Text>
        )}
      </View>

      <Text numberOfLines={2} style={[styles.cardTitle, { color: colors.text }]}>
        {manga.title}
      </Text>
    </TouchableOpacity>
  );
}

export function LibraryScreen({ onOpenManga, onGoBrowse }: Props) {
  const { list, entries, addOrUpdateManga, removeManga } = useLibrary();
  const { mode, colors, toggleTheme } = useTheme();
  const [category, setCategory] = useState<"All" | LibraryCategory>("All");
  const [filter, setFilter] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [popular, setPopular] = useState<MangaItem[]>(cachedPopular);
  const [enrichedMap, setEnrichedMap] = useState<Record<string, MangaItem>>({});

  useEffect(() => {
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
    return () => { active = false; };
  }, [list]);

  useEffect(() => {
    if (cachedPopular.length > 0) return;
    browseUnified({ mode: "popular", format: "all", page: 1 })
      .then((res) => {
        cachedPopular = res.items.slice(0, 8);
        setPopular(cachedPopular);
      })
      .catch(() => {});
  }, []);

  const filtered = useMemo(() => {
    return list.map((entry) => {
      if (entry.manga.sourceId === "anilist") return entry;
      const enriched = enrichedMap[`${entry.manga.sourceId}:${entry.manga.id}`] ?? applyCachedAniList([entry.manga])[0];
      return enriched ? { ...entry, manga: enriched } : entry;
    }).filter((entry) => {
      if (category !== "All" && entry.category !== category) return false;
      if (
        filter.trim() &&
        !entry.manga.title.toLowerCase().includes(filter.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [list, enrichedMap, category, filter]);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Clean Top Bar */}
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <BookMarked size={20} color="#818cf8" />
          <Text style={[styles.brandTitle, { color: colors.text }]}>Library</Text>
        </View>

        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchableOpacity
            onPress={toggleTheme}
            style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            {mode === "dark" ? (
              <Sun size={18} color="#fbbf24" />
            ) : (
              <Moon size={18} color="#4f46e5" />
            )}
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              setSearchOpen((v) => !v);
              if (searchOpen) setFilter("");
            }}
            style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            {searchOpen ? (
              <X size={18} color={colors.text} />
            ) : (
              <Search size={18} color={colors.text} />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {searchOpen && (
        <View style={styles.searchWrap}>
          <Search size={15} color="#71717a" />
          <TextInput
            value={filter}
            onChangeText={setFilter}
            placeholder="Filter your library..."
            placeholderTextColor="#71717a"
            autoFocus
            style={styles.searchInput}
          />
        </View>
      )}

      {/* Category Filter Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.catContent}
      >
        {CATEGORIES.map((c) => (
          <TouchableOpacity
            key={c}
            onPress={() => setCategory(c)}
            style={[styles.catPill, category === c && styles.catPillActive]}
          >
            <Text
              style={[styles.catText, category === c && styles.catTextActive]}
            >
              {c}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Saved Series Section */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Your Collection</Text>
        <Text style={styles.sectionCount}>{filtered.length} titles</Text>
      </View>

      {filtered.length === 0 ? (
        <View style={[styles.emptyBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            {list.length === 0 ? "No saved series yet" : "No matches found"}
          </Text>
          <Text style={styles.emptySub}>
            Tap + on any popular title below or explore the full catalog.
          </Text>
          <TouchableOpacity onPress={onGoBrowse} style={styles.cta}>
            <Compass size={15} color="#ffffff" />
            <Text style={styles.ctaText}>Explore Catalog</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.twoColGrid}>
          {filtered.map((entry, idx) => (
            <EditorialCard
              key={`${entry.manga.sourceId}:${entry.manga.id}`}
              manga={entry.manga}
              topBadge={`#${idx + 1}`}
              leftMeta={
                entry.lastReadChapterTitle ??
                `${entry.readChapterIds.length} read`
              }
              rightMeta={entry.category}
              onPress={() => onOpenManga(entry.manga)}
              onRemove={() =>
                Alert.alert(
                  "Remove from Library",
                  `Remove "${entry.manga.title}" from your collection?`,
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Remove",
                      style: "destructive",
                      onPress: () => void removeManga(entry.manga.sourceId, entry.manga.id),
                    },
                  ]
                )
              }
            />
          ))}
        </View>
      )}

      {/* Popular Shelf (2-column Comix-style section) */}
      {popular.length > 0 && (
        <>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Most Recent Popular</Text>
            <TouchableOpacity onPress={onGoBrowse} style={styles.seeAllBtn}>
              <Text style={styles.seeAllText}>Browse all</Text>
              <ChevronRight size={14} color="#818cf8" />
            </TouchableOpacity>
          </View>

          <View style={styles.twoColGrid}>
            {popular.map((item, idx) => {
              const saved = Boolean(entries[`${item.sourceId}:${item.id}`]);
              return (
                <EditorialCard
                  key={`${item.sourceId}:${item.id}`}
                  manga={item}
                  topBadge={`#${idx + 1}`}
                  leftMeta={item.isWebtoon ? "Webtoon" : "Manga"}
                  rightMeta={item.status ?? "Ongoing"}
                  isSaved={saved}
                  onQuickAdd={() => void addOrUpdateManga(item, "Reading")}
                  onPress={() => onOpenManga(item)}
                />
              );
            })}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#09090b" },
  scrollContent: { paddingBottom: 28 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  brandTitle: { color: "#ffffff", fontSize: 22, fontWeight: "700" },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#27272a",
    alignItems: "center",
    justifyContent: "center",
  },
  searchWrap: {
    marginHorizontal: 14,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#18181b",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#27272a",
    paddingHorizontal: 12,
    height: 40,
    gap: 8,
  },
  searchInput: { flex: 1, color: "#f4f4f5", fontSize: 14 },
  catContent: { paddingHorizontal: 14, paddingVertical: 6, gap: 8 },
  catPill: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#27272a",
  },
  catPillActive: { backgroundColor: "#4f46e5", borderColor: "#6366f1" },
  catText: { color: "#a1a1aa", fontSize: 12, fontWeight: "600" },
  catTextActive: { color: "#ffffff" },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    marginTop: 16,
    marginBottom: 10,
  },
  sectionTitle: { color: "#ffffff", fontSize: 16, fontWeight: "700" },
  sectionCount: { color: "#71717a", fontSize: 12, fontWeight: "600" },
  seeAllBtn: { flexDirection: "row", alignItems: "center", gap: 2 },
  seeAllText: { color: "#818cf8", fontSize: 12, fontWeight: "600" },
  twoColGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 14,
    gap: 12,
  },
  card: {
    width: COL2_WIDTH,
    marginBottom: 8,
  },
  coverWrap: {
    width: "100%",
    aspectRatio: 3 / 4.2,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#18181b",
  },
  cover: { width: "100%", height: "100%" },
  noCover: { flex: 1, alignItems: "center", justifyContent: "center" },
  noCoverText: { color: "#52525b", fontSize: 12 },
  rankPill: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: "rgba(9,9,11,0.78)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  rankText: { color: "#ffffff", fontSize: 11, fontWeight: "700" },
  removeBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(9,9,11,0.78)",
    borderWidth: 1,
    borderColor: "rgba(248,113,113,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  plusBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(9,9,11,0.78)",
    alignItems: "center",
    justifyContent: "center",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 7,
    gap: 6,
  },
  leftMeta: { flex: 1, color: "#a1a1aa", fontSize: 11, fontWeight: "500" },
  rightMeta: { color: "#71717a", fontSize: 11, textTransform: "capitalize" },
  cardTitle: {
    color: "#f4f4f5",
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 17,
    marginTop: 3,
  },
  emptyBox: {
    marginHorizontal: 14,
    padding: 20,
    borderRadius: 14,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#27272a",
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: { color: "#ffffff", fontSize: 15, fontWeight: "700" },
  emptySub: { color: "#71717a", fontSize: 12, textAlign: "center" },
  cta: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#4f46e5",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  ctaText: { color: "#ffffff", fontSize: 13, fontWeight: "600" },
});