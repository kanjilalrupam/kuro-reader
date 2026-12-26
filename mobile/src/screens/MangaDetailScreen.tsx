import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  ArrowLeft,
  ArrowUpDown,
  Bookmark,
  BookOpen,
  Check,
  ExternalLink,
  Globe,
  Layers,
  Tv,
  Trash2,
  X,
} from "lucide-react-native";
import { WebView } from "react-native-webview";
import { fetchAniListInfo, type AniListMangaInfo } from "../sources/anilist";

import { getMangaDetails } from "../sources/unified";
import { mangaKey, useLibrary } from "../storage/store";
import type {
  Chapter,
  LibraryCategory,
  MangaDetails,
  MangaItem,
} from "../types";

const CATEGORIES: LibraryCategory[] = [
  "Reading",
  "Plan to Read",
  "Completed",
  "On Hold",
  "Dropped",
];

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
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sortDesc, setSortDesc] = useState(true);
  const [expandedDesc, setExpandedDesc] = useState(false);
  const [webViewOpen, setWebViewOpen] = useState(false);
  const [aniList, setAniList] = useState<AniListMangaInfo | null>(null);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  

  const load = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const d = await getMangaDetails(manga.sourceId, manga.id);
      setDetails(d);
      if (d.sources && d.sources.length > 0) {
        setSelectedSourceId((prev) =>
          prev && d.sources?.some((s) => s.sourceId === prev)
            ? prev
            : d.sources![0].sourceId
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load series");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manga.sourceId, manga.id]);

  useEffect(() => {
    const title = details?.title ?? manga.title;
    if (!title) return;
    let active = true;
    void fetchAniListInfo(title).then((info) => {
      if (active) setAniList(info);
    });
    return () => {
      active = false;
    };
  }, [details?.title, manga.title]);



  const activeChapters = useMemo(() => {
    if (!details) return [];
    if (details.sources && details.sources.length > 0) {
      const picked = details.sources.find((s) => s.sourceId === selectedSourceId) ?? details.sources[0];
      return picked.chapters;
    }
    return details.chapters;
  }, [details, selectedSourceId]);

  const sortedChapters = useMemo(() => {
    return [...activeChapters].sort((a, b) => {
      const na = a.chapterNumber ?? -1;
      const nb = b.chapterNumber ?? -1;
      return sortDesc ? nb - na : na - nb;
    });
  }, [activeChapters, sortDesc]);

  const readSet = useMemo(
    () => new Set(libraryEntry?.readChapterIds ?? []),
    [libraryEntry]
  );

  const resumeChapter = useMemo(() => {
    if (activeChapters.length === 0) return null;
    if (libraryEntry?.lastReadChapterId) {
      const found = activeChapters.find(
        (c) => c.id === libraryEntry.lastReadChapterId
      );
      if (found) return found;
    }
    const asc = [...activeChapters].sort(
      (a, b) => (a.chapterNumber ?? 0) - (b.chapterNumber ?? 0)
    );
    return asc.find((c) => !readSet.has(c.id)) ?? asc[0];
  }, [activeChapters, libraryEntry, readSet]);

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onBack} style={styles.iconBtn}>
          <ArrowLeft size={20} color="#ffffff" />
        </TouchableOpacity>
        <Text numberOfLines={1} style={styles.topTitle}>
          {aniList?.title ?? details?.title ?? manga.title}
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
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              tintColor="#818cf8"
              colors={["#6366f1"]}
            />
          }
          ListHeaderComponent={
            <View style={styles.heroWrap}>
              {(details.coverUrl || aniList?.coverUrl) ? (
                <Image
                  source={{
                    uri: aniList?.coverUrl || details.coverUrl || "",
                    headers: !aniList?.coverUrl && details.coverUrl ? details.coverHeaders : undefined,
                  }}
                  style={styles.backdrop}
                  blurRadius={18}
                />
              ) : null}
              <View style={styles.backdropOverlay} />

              <View style={styles.hero}>
                <View style={styles.heroRow}>
                  <Image
                    source={{
                      uri: aniList?.coverUrl || details.coverUrl || "",
                      headers: !aniList?.coverUrl && details.coverUrl ? details.coverHeaders : undefined,
                    }}
                    style={styles.cover}
                  />
                  <View style={styles.heroMeta}>
                    <Text style={styles.title}>{aniList?.title || details.title}</Text>
                    {details.author && (
                      <Text style={styles.author}>{details.author}</Text>
                    )}
                    {aniList && aniList.altTitles.length > 0 && (
                      <Text numberOfLines={2} style={styles.altTitles}>
                        Alt: {aniList.altTitles.slice(0, 4).join(" • ")}
                      </Text>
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
                      {aniList?.averageScore != null && (
                        <View style={styles.aniBadge}>
                          <Text style={styles.aniBadgeText}>
                            AniList {aniList.averageScore}%
                          </Text>
                        </View>
                      )}

                    </View>
                  </View>
                </View>

                {details.tags && details.tags.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.tagRow}
                  >
                    {details.tags.map((tag) => (
                      <View key={tag} style={styles.tagChip}>
                        <Text style={styles.tagText}>{tag}</Text>
                      </View>
                    ))}
                  </ScrollView>
                )}

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setExpandedDesc((v) => !v)}
                >
                  <Text
                    numberOfLines={expandedDesc ? undefined : 3}
                    style={styles.desc}
                  >
                    {details.description}
                  </Text>
                  <Text style={styles.expandHint}>
                    {expandedDesc ? "Show less" : "Read more"}
                  </Text>
                </TouchableOpacity>

                <View style={styles.actions}>
                  {resumeChapter && (
                    <TouchableOpacity
                      onPress={() =>
                        onOpenReader(details, resumeChapter, activeChapters)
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
                      style={styles.removeBtn}
                    >
                      <Trash2 size={16} color="#fca5a5" />
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      onPress={() => addOrUpdateManga(details, "Reading")}
                      style={styles.libBtn}
                    >
                      <Bookmark size={17} color="#818cf8" />
                      <Text style={styles.libBtnText}>Save</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {libraryEntry && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.catRow}
                  >
                    {CATEGORIES.map((c) => {
                      const active = libraryEntry.category === c;
                      return (
                        <TouchableOpacity
                          key={c}
                          onPress={() => addOrUpdateManga(details, c)}
                          style={[styles.catPill, active && styles.catPillActive]}
                        >
                          <Text
                            style={[
                              styles.catText,
                              active && styles.catTextActive,
                            ]}
                          >
                            {c}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}

                  {aniList?.animeAdaptation && (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => void Linking.openURL(aniList.animeAdaptation!.siteUrl)}
                    style={styles.animeCard}
                  >
                    {aniList.animeAdaptation.coverUrl ? (
                      <Image
                        source={{ uri: aniList.animeAdaptation.coverUrl }}
                        style={styles.animePoster}
                      />
                    ) : null}
                    <View style={styles.animeMeta}>
                      <View style={styles.animeTagRow}>
                        <Tv size={12} color="#a5b4fc" />
                        <Text style={styles.animeTag}>ANIME ADAPTATION</Text>
                      </View>
                      <Text numberOfLines={1} style={styles.animeTitle}>
                        {aniList.animeAdaptation.title}
                      </Text>
                      <Text numberOfLines={1} style={styles.animeSub}>
                        {[
                          aniList.animeAdaptation.episodes
                            ? `${aniList.animeAdaptation.episodes} Eps`
                            : null,
                          aniList.animeAdaptation.status,
                          aniList.animeAdaptation.averageScore
                            ? `★ ${aniList.animeAdaptation.averageScore}%`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" • ")}
                      </Text>
                    </View>
                    <ExternalLink size={16} color="#818cf8" />
                  </TouchableOpacity>
                )}

              {details.sources && details.sources.length > 0 && (
                <View style={styles.sourcesSection}>
                  <View style={styles.sourcesLabelRow}>
                    <Layers size={14} color="#818cf8" />
                    <Text style={styles.sourcesLabel}>
                      Sources ({details.sources.length})
                    </Text>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.sourcesList}
                  >
                    {details.sources.map((src) => {
                      const active =
                        (selectedSourceId ?? details.sources![0].sourceId) ===
                        src.sourceId;
                      return (
                        <TouchableOpacity
                          key={`${src.sourceId}:${src.mangaId}`}
                          onPress={() => setSelectedSourceId(src.sourceId)}
                          style={[
                            styles.sourceChip,
                            active && styles.sourceChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.sourceChipText,
                              active && styles.sourceChipTextActive,
                            ]}
                          >
                            {src.sourceName} ({src.chapters.length})
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}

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
            </View>
          }
          renderItem={({ item }) => {
            const isRead = readSet.has(item.id);
            return (
              <TouchableOpacity
                onPress={() => onOpenReader(details, item, activeChapters)}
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
            source={{
              uri: details?.webUrl || manga.webUrl || "https://mangadex.org",
            }}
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
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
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
  heroWrap: { position: "relative", overflow: "hidden" },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 230,
    opacity: 0.28,
  },
  backdropOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 230,
    backgroundColor: "rgba(9,9,11,0.55)",
  },
  hero: { padding: 14, gap: 12 },
  heroRow: { flexDirection: "row", gap: 14 },
  cover: {
    width: 112,
    height: 158,
    borderRadius: 12,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#3f3f46",
  },
  heroMeta: { flex: 1, gap: 6, justifyContent: "center" },
  title: { color: "#ffffff", fontSize: 18, fontWeight: "700", lineHeight: 23 },
  author: { color: "#a1a1aa", fontSize: 13 },
  altTitles: { color: "#94a3b8", fontSize: 11, lineHeight: 15 },
  badges: { flexDirection: "row", gap: 6, marginTop: 2 },
  webtoonBadge: {
    backgroundColor: "#7c3aed",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: { color: "#ffffff", fontSize: 10, fontWeight: "700" },
  statusBadge: {
    backgroundColor: "rgba(16,185,129,0.18)",
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.35)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusText: {
    color: "#6ee7b7",
    fontSize: 10,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  tagRow: { gap: 6, paddingVertical: 2 },
  tagChip: {
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#27272a",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  tagText: { color: "#d4d4d8", fontSize: 11, fontWeight: "500" },
  desc: { color: "#d4d4d8", fontSize: 13, lineHeight: 19 },
  expandHint: {
    color: "#818cf8",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 4,
  },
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
    paddingHorizontal: 18,
    borderRadius: 12,
  },
  libBtnText: { color: "#e4e4e7", fontSize: 13, fontWeight: "600" },
  removeBtn: {
    backgroundColor: "rgba(239,68,68,0.12)",
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.3)",
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: 12,
  },
  catRow: { gap: 6 },
  catPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#27272a",
  },
  catPillActive: {
    backgroundColor: "rgba(79,70,229,0.22)",
    borderColor: "#6366f1",
  },
  catText: { color: "#a1a1aa", fontSize: 11, fontWeight: "600" },
  catTextActive: { color: "#c7d2fe" },
  chHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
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
  aniBadge: {
    backgroundColor: "rgba(56,189,248,0.16)",
    borderWidth: 1,
    borderColor: "rgba(56,189,248,0.35)",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  aniBadgeText: { color: "#7dd3fc", fontSize: 10, fontWeight: "700" },
  animeCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "rgba(24,24,32,0.92)",
    borderWidth: 1,
    borderColor: "rgba(99,102,241,0.35)",
    borderRadius: 14,
    padding: 10,
    marginHorizontal: 14,
    marginTop: 10,
    marginBottom: 4,
  },
  animePoster: {
    width: 46,
    height: 64,
    borderRadius: 8,
    backgroundColor: "#09090b",
  },
  animeMeta: { flex: 1, gap: 3 },
  animeTagRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  animeTag: { color: "#a5b4fc", fontSize: 10, fontWeight: "800", letterSpacing: 0.6 },
  animeTitle: { color: "#ffffff", fontSize: 14, fontWeight: "700" },
  animeSub: { color: "#a1a1aa", fontSize: 11 },
  sourcesSection: {
    paddingHorizontal: 14,
    paddingTop: 10,
    gap: 8,
  },
  sourcesLabelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  sourcesLabel: { color: "#e4e4e7", fontSize: 13, fontWeight: "700" },
  sourcesList: { gap: 8, paddingVertical: 2 },
  sourceChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#27272a",
  },
  sourceChipActive: {
    backgroundColor: "#4f46e5",
    borderColor: "#6366f1",
  },
  sourceChipText: { color: "#a1a1aa", fontSize: 12, fontWeight: "600" },
  sourceChipTextActive: { color: "#ffffff" },
});