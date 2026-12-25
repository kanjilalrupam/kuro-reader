import React, { useMemo, useState } from "react";
import {
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { BookMarked, Compass, Search } from "lucide-react-native";
import { MangaCard } from "../components/MangaCard";
import { useLibrary } from "../storage/store";
import type { LibraryCategory, MangaItem } from "../types";

const CATEGORIES: Array<"All" | LibraryCategory> = [
  "All",
  "Reading",
  "Plan to Read",
  "Completed",
  "On Hold",
  "Dropped",
];

interface Props {
  onOpenManga: (manga: MangaItem) => void;
  onGoBrowse: () => void;
}

export function LibraryScreen({ onOpenManga, onGoBrowse }: Props) {
  const { list } = useLibrary();
  const [category, setCategory] = useState<"All" | LibraryCategory>("All");
  const [filter, setFilter] = useState("");

  const filtered = useMemo(() => {
    return list.filter((entry) => {
      if (category !== "All" && entry.category !== category) return false;
      if (
        filter.trim() &&
        !entry.manga.title.toLowerCase().includes(filter.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [list, category, filter]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <BookMarked size={22} color="#818cf8" />
          <Text style={styles.title}>Library</Text>
        </View>
        <View style={styles.searchWrap}>
          <Search size={16} color="#71717a" />
          <TextInput
            value={filter}
            onChangeText={setFilter}
            placeholder="Filter library..."
            placeholderTextColor="#71717a"
            style={styles.searchInput}
          />
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.catBar}
        contentContainerStyle={styles.catContent}
      >
        {CATEGORIES.map((c) => (
          <TouchableOpacity
            key={c}
            onPress={() => setCategory(c)}
            style={[styles.catPill, category === c && styles.catPillActive]}
          >
            <Text
              style={[
                styles.catText,
                category === c && styles.catTextActive,
              ]}
            >
              {c}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {filtered.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>
            {list.length === 0 ? "Your library is empty" : "No matches found"}
          </Text>
          <Text style={styles.emptySub}>
            Explore the unified catalog to add Manga and Manhwa to your library.
          </Text>
          <TouchableOpacity onPress={onGoBrowse} style={styles.cta}>
            <Compass size={16} color="#ffffff" />
            <Text style={styles.ctaText}>Browse Catalog</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filtered}
          numColumns={3}
          keyExtractor={(item) => `${item.manga.sourceId}:${item.manga.id}`}
          contentContainerStyle={styles.grid}
          renderItem={({ item }) => (
            <MangaCard
              manga={item.manga}
              onPress={() => onOpenManga(item.manga)}
              subtitle={
                item.lastReadChapterTitle ??
                `${item.readChapterIds.length} read`
              }
            />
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
  searchWrap: {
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
  catBar: { maxHeight: 46, marginTop: 10 },
  catContent: { paddingHorizontal: 14, gap: 8, alignItems: "center" },
  catPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#27272a",
  },
  catPillActive: { backgroundColor: "#4f46e5", borderColor: "#6366f1" },
  catText: { color: "#a1a1aa", fontSize: 12, fontWeight: "600" },
  catTextActive: { color: "#ffffff" },
  grid: { padding: 10, paddingBottom: 24 },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 10,
  },
  emptyTitle: { color: "#ffffff", fontSize: 17, fontWeight: "700" },
  emptySub: { color: "#71717a", fontSize: 13, textAlign: "center" },
  cta: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#4f46e5",
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  ctaText: { color: "#ffffff", fontSize: 14, fontWeight: "600" },
});