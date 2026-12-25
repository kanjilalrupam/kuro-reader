import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  ArrowLeft,
  ArrowUpDown,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Check,
  Globe,
  Trash2,
  X,
} from "lucide-react-native";
import { WebView } from "react-native-webview";
import { getMangaDetails } from "../sources/unified";
import { mangaKey, useLibrary } from "../storage/store";
import type { Chapter, MangaDetails, MangaItem } from "../types";

interface Props {
  manga: MangaItem;
  onBack: () => void;
  onOpenReader: (
    manga: MangaDetails,
    chapter: Chapter,
    allChapters: Chapter[]
  ) => void;
}

export function MangaDetailScreen({ manga, onBack, onOpenReader }: Props) {
  const { entries, addOrUpdateManga, removeManga, markChapterRead } =
    useLibrary();
  const libraryEntry = entries[mangaKey(manga.sourceId, manga.id)];

  const [details, setDetails] = useState<MangaDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortDesc, setSortDesc] = useState(true);
  const [webViewOpen, setWebViewOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const d = await getMangaDetails(manga.sourceId, manga.id);
      setDetails(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load series");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manga.sourceId, manga.id]);

  const sortedChapters = useMemo(() => {
    if (!details) return [];
    return [...details.chapters].sort((a, b) => {
      const na = a.chapterNumber ?? -1;
      const nb = b.chapterNumber ?? -1;
      return sortDesc ? nb - na : na - nb;
    });
  }, [details, sortDesc]);

  const readSet = useMemo(
    () => new Set(libraryEntry?.readChapterIds ?? []),
    [libraryEntry]
  );

  const resumeChapter = useMemo(() => {
    if (!details || details.chapters.length === 0) return null;
    if (libraryEntry?.lastReadChapterId) {
      const found = details.chapters.find(
        (c) => c.id === libraryEntry.lastReadChapterId
      );
      if (found) return found;
    }
    const asc = [...details.chapters].sort(
      (a, b) => (a.chapterNumber ?? 0) - (b.chapterNumber ?? 0)
    );
    return asc.find((c) => !readSet.has(c.id)) ?? asc[0];
  }, [details, libraryEntry, readSet]);

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onBack} style={styles.iconBtn}>
          <ArrowLeft size={20} color="#ffffff" />
        </TouchableOpacity>
        <Text numberOfLines={1} style={styles.topTitle}>
          {details?.title ?? manga.title}
        </Text>
        {(details?.webUrl || manga.webUrl) && (
          <TouchableOpacity
            onPress={() => setWebViewOpen(true)}
            style={styles.iconBtn}
          >
            <Globe size={19} color="#a5b4fc" />
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#6366f1" />
          <Text style={styles.loadingText}>Loading chapters...</Text>
        </View>
      ) : error || !details ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error ?? "Not found"}</Text>
          <View style={styles.errorActions}>
            <TouchableOpacity onPress={() => void load()} style={styles.retryBtn}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
            {(manga.webUrl || details?.webUrl) && (
              <TouchableOpacity
                onPress={() => setWebViewOpen(true)}
                style={styles.webBtn}
              >
                <Globe size={15} color="#ffffff" />
                <Text style={styles.retryText}>Open in WebView</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      ) : (
        <FlatList
          data={sortedChapters}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <View style={styles.hero}>
              <View style={styles.heroRow}>
                <Image
                  source={{
                    uri: details.coverUrl,
                    headers: details.coverHeaders,
                  }}
                  style={styles.cover}
                />
                <View style={styles.heroMeta}>
                  <Text style={styles.title}>{details.title}</Text>
                  {details.author && (
                    <Text style={styles.author}>{details.author}</Text>
                  )}
                  <View style={styles.badges}>
                    {details.isWebtoon && (
                      <View style={styles.webtoonBadge}>
                        <Text style={styles.badgeText}>WEBTOON</Text>
                      </View>
                    )}
                    {details.status && (
                      <View style={styles.statusBadge}>
                        <Text style={styles.statusText}>{details.status}</Text>
                      </View>
                    )}
                  </View>
                </View>
              </View>

              <Text numberOfLines={4} style={styles.desc}>
                {details.description}
              </Text>

              <View style={styles.actions}>
                {resumeChapter && (
                  <TouchableOpacity
                    onPress={() =>
                      onOpenReader(details, resumeChapter, details.chapters)
                    }
                    style={styles.readBtn}
                  >
                    <BookOpen size={17} color="#ffffff" />
                    <Text style={styles.readBtnText}>
                      {libraryEntry?.lastReadChapterId
                        ? "Continue Reading"
                        : "Start Reading"}
                    </Text>
                  </TouchableOpacity>
                )}

                {libraryEntry ? (
                  <TouchableOpacity
                    onPress={() => removeManga(manga.sourceId, manga.id)}
                    style={styles.libSavedBtn}
                  >
                    <BookmarkCheck size={17} color="#34d399" />
                    <Trash2 size={15} color="#a1a1aa" />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    onPress={() => addOrUpdateManga(details, "Reading")}
                    style={styles.libBtn}
                  >
                    <Bookmark size={17} color="#818cf8" />
                    <Text style={styles.libBtnText}>Add</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.chHeader}>
                <Text style={styles.chCount}>
                  Chapters ({sortedChapters.length})
                </Text>
                <TouchableOpacity
                  onPress={() => setSortDesc((v) => !v)}
                  style={styles.sortBtn}
                >
                  <ArrowUpDown size={14} color="#e4e4e7" />
                  <Text style={styles.sortText}>
                    {sortDesc ? "Newest" : "Oldest"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          }
          renderItem={({ item }) => {
            const isRead = readSet.has(item.id);
            return (
              <TouchableOpacity
                onPress={() => onOpenReader(details, item, details.chapters)}
                style={styles.chRow}
              >
                <View style={styles.chMeta}>
                  <Text
                    numberOfLines={1}
                    style={[styles.chTitle, isRead && styles.chTitleRead]}
                  >
                    {item.title}
                  </Text>
                  <Text style={styles.chSub}>
                    {item.scanlator || "English"}
                    {item.publishedAt
                      ? ` • ${new Date(item.publishedAt).toLocaleDateString()}`
                      : ""}
                  </Text>
                </View>
                {libraryEntry && (
                  <TouchableOpacity
                    onPress={() =>
                      markChapterRead(
                        manga.sourceId,
                        manga.id,
                        item.id,
                        !isRead,
                        item.title
                      )
                    }
                    style={[styles.checkBtn, isRead && styles.checkBtnActive]}
                  >
                    <Check size={14} color={isRead ? "#818cf8" : "#71717a"} />
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
            );
          }}
        />
      )}

      <Modal visible={webViewOpen} animationType="slide">
        <View style={styles.webModal}>
          <View style={styles.webBar}>
            <Text style={styles.webBarTitle}>Browser View</Text>
            <TouchableOpacity
              onPress={() => {
                setWebViewOpen(false);
                void load();
              }}
              style={styles.iconBtn}
            >
              <X size={20} color="#ffffff" />
            </TouchableOpacity>
          </View>
          <WebView
            source={{ uri: details?.webUrl || manga.webUrl || "https://mangadex.org" }}
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#09090b" },
  topBar: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#27272a",
    gap: 10,
  },
  iconBtn: { padding: 8, borderRadius: 10, backgroundColor: "#18181b" },
  topTitle: { flex: 1, color: "#ffffff", fontSize: 16, fontWeight: "700" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
  loadingText: { color: "#a1a1aa", fontSize: 13 },
  errorText: { color: "#fca5a5", fontSize: 13, textAlign: "center" },
  errorActions: { flexDirection: "row", gap: 10 },
  retryBtn: {
    backgroundColor: "#27272a",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  webBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#4f46e5",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryText: { color: "#ffffff", fontSize: 13, fontWeight: "600" },
  listContent: { paddingBottom: 32 },
  hero: { padding: 14, gap: 12 },
  heroRow: { flexDirection: "row", gap: 14 },
  cover: { width: 110, height: 156, borderRadius: 12, backgroundColor: "#18181b" },
  heroMeta: { flex: 1, gap: 6 },
  title: { color: "#ffffff", fontSize: 18, fontWeight: "700" },
  author: { color: "#a1a1aa", fontSize: 13 },
  badges: { flexDirection: "row", gap: 6, marginTop: 4 },
  webtoonBadge: {
    backgroundColor: "#7c3aed",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: { color: "#ffffff", fontSize: 10, fontWeight: "700" },
  statusBadge: {
    backgroundColor: "rgba(16,185,129,0.15)",
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.3)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusText: { color: "#6ee7b7", fontSize: 10, fontWeight: "600", textTransform: "capitalize" },
  desc: { color: "#d4d4d8", fontSize: 13, lineHeight: 19 },
  actions: { flexDirection: "row", gap: 10 },
  readBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#4f46e5",
    paddingVertical: 12,
    borderRadius: 12,
  },
  readBtnText: { color: "#ffffff", fontSize: 14, fontWeight: "700" },
  libBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#3f3f46",
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  libBtnText: { color: "#e4e4e7", fontSize: 13, fontWeight: "600" },
  libSavedBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "rgba(52,211,153,0.4)",
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  chHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#27272a",
  },
  chCount: { color: "#ffffff", fontSize: 16, fontWeight: "700" },
  sortBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#18181b",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#27272a",
  },
  sortText: { color: "#e4e4e7", fontSize: 12, fontWeight: "600" },
  chRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#18181b",
  },
  chMeta: { flex: 1, gap: 2 },
  chTitle: { color: "#f4f4f5", fontSize: 14, fontWeight: "500" },
  chTitleRead: { color: "#71717a" },
  chSub: { color: "#71717a", fontSize: 11 },
  checkBtn: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#27272a",
  },
  checkBtnActive: {
    backgroundColor: "rgba(99,102,241,0.15)",
    borderColor: "rgba(99,102,241,0.4)",
  },
  webModal: { flex: 1, backgroundColor: "#09090b" },
  webBar: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#27272a",
  },
  webBarTitle: { color: "#ffffff", fontSize: 15, fontWeight: "700" },
});