import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  ArrowLeft,
  ArrowUpDown,
  Bookmark,
  Check,
  ChevronRight,
  Download,
  Globe,
  MoreHorizontal,
  Share2,
  Tv,
  X,
} from "lucide-react-native";
import { WebView } from "react-native-webview";
import { fetchAniListInfo, type AniListMangaInfo } from "../sources/anilist";
import { downloadPagesToDisk } from "../storage/downloader";
import { getChapterPages, getChapterWebUrl, getMangaDetails, isCloudflareSource, parseSourceDetailsHtml, parseSourcePagesHtml } from "../sources/unified";
import {
  mangaKey,
  useDownloads,
  useHistory,
  useLibrary,
} from "../storage/store";
import { useTheme } from "../theme";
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
  const { colors } = useTheme();
  const { entries, addOrUpdateManga, removeManga, markChapterRead } =
    useLibrary();
  const { items: historyItems } = useHistory();
  const { downloads, saveDownloadedChapter } = useDownloads();

  const libraryEntry = entries[mangaKey(manga.sourceId, manga.id)];

  const [details, setDetails] = useState<MangaDetails | null>(null);
  const [aniList, setAniList] = useState<AniListMangaInfo | null>(null);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [pendingSourceId, setPendingSourceId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sortDesc, setSortDesc] = useState(true);
  const [expandedDesc, setExpandedDesc] = useState(false);

  const [sourceSheetOpen, setSourceSheetOpen] = useState(false);
  const [shelfSheetOpen, setShelfSheetOpen] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpQuery, setJumpQuery] = useState("");
  const [longPressCh, setLongPressCh] = useState<Chapter | null>(null);
  const [downloadingChId, setDownloadingChId] = useState<string | null>(null);
  const [webViewOpen, setWebViewOpen] = useState(false);
  const webViewRef = useRef<WebView<{}> | null>(null);
  const webViewParsedRef = useRef<MangaDetails | null>(null);
  const [bgWebViewActive, setBgWebViewActive] = useState(false);
  const bgWebViewRef = useRef<WebView<{}> | null>(null);
  const bgTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [dlBgTask, setDlBgTask] = useState<{ url: string; sourceId: string } | null>(null);
  const dlBgRef = useRef<WebView<{}> | null>(null);
  const dlResolveRef = useRef<((pages: import("../types").PageItem[]) => void) | null>(null);
  const dlRejectRef = useRef<((err: Error) => void) | null>(null);

  const applyWebViewDetails = (parsed: MangaDetails) => {
    const merged: MangaDetails = {
      ...parsed,
      title: manga.title || parsed.title,
      coverUrl: manga.coverUrl || parsed.coverUrl,
      coverHeaders: manga.coverUrl ? manga.coverHeaders : parsed.coverHeaders,
    };
    webViewParsedRef.current = merged;
    setDetails(merged);
    setError(null);
    setLoading(false);
    setRefreshing(false);
  };

  const load = async (isRefresh = false) => {
    if (bgTimeoutRef.current) {
      clearTimeout(bgTimeoutRef.current);
      bgTimeoutRef.current = null;
    }
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    let handedOffToBgWebView = false;
    try {
      const d = await getMangaDetails(manga.sourceId, manga.id, manga.title);
      setDetails(d);
      if (d.sources && d.sources.length > 0) {
        setSelectedSourceId((prev) =>
          prev && d.sources?.some((s) => s.sourceId === prev)
            ? prev
            : d.sources![0].sourceId
        );
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to load series";
      if (isCloudflareSource(manga.sourceId) && manga.webUrl && msg.includes("verification")) {
        handedOffToBgWebView = true;
        setBgWebViewActive(true);
        bgTimeoutRef.current = setTimeout(() => {
          setBgWebViewActive(false);
          setLoading(false);
          setRefreshing(false);
          setDetails((curr) => {
            if (!curr) setError(msg);
            return curr;
          });
        }, 6500);
      } else if (!isRefresh) {
        setError(msg);
      }
    } finally {
      if (!handedOffToBgWebView) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  useEffect(() => {
    return () => {
      if (bgTimeoutRef.current) clearTimeout(bgTimeoutRef.current);
    };
  }, []);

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

  const activeSource = useMemo(() => {
    if (!details?.sources || details.sources.length === 0) return null;
    return (
      details.sources.find((s) => s.sourceId === selectedSourceId) ??
      details.sources[0]
    );
  }, [details, selectedSourceId]);

  const activeChapters = useMemo(
    () => activeSource?.chapters ?? details?.chapters ?? [],
    [activeSource, details]
  );

  const sortedChapters = useMemo(() => {
    const base = [...activeChapters].sort((a, b) => {
      const na = a.chapterNumber ?? -1;
      const nb = b.chapterNumber ?? -1;
      return sortDesc ? nb - na : na - nb;
    });
    if (!jumpQuery.trim()) return base;
    return base.filter(
      (c) =>
        c.title.toLowerCase().includes(jumpQuery.trim().toLowerCase()) ||
        String(c.chapterNumber ?? "").includes(jumpQuery.trim())
    );
  }, [activeChapters, sortDesc, jumpQuery]);

  const readSet = useMemo(
    () => new Set(libraryEntry?.readChapterIds ?? []),
    [libraryEntry]
  );

  const historyMap = useMemo(() => {
    const m = new Map<string, { page: number; totalPages: number }>();
    for (const h of historyItems) {
      if (h.mangaId === manga.id || h.mangaTitle === (aniList?.title || details?.title)) {
        m.set(h.chapterId, { page: h.page, totalPages: h.totalPages });
      }
    }
    return m;
  }, [historyItems, manga.id, aniList?.title, details?.title]);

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

  function fetchPagesViaBgWebView(sourceId: string, chapterId: string): Promise<import("../types").PageItem[]> {
    const url = getChapterWebUrl(sourceId, chapterId);
    if (!url) return Promise.reject(new Error("No chapter URL for WebView download"));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        dlResolveRef.current = null;
        dlRejectRef.current = null;
        setDlBgTask(null);
        reject(new Error("Verification required. Open the chapter or WebView once to verify."));
      }, 8000);
      dlResolveRef.current = (pages) => {
        clearTimeout(timer);
        dlResolveRef.current = null;
        dlRejectRef.current = null;
        setDlBgTask(null);
        resolve(pages);
      };
      dlRejectRef.current = (err) => {
        clearTimeout(timer);
        dlResolveRef.current = null;
        dlRejectRef.current = null;
        setDlBgTask(null);
        reject(err);
      };
      setDlBgTask({ url, sourceId });
    });
  }

  async function downloadChapter(ch: Chapter) {
    if (!details) return;
    const srcId = ch.sourceId || details.sourceId;
    const key = `${srcId}:${details.id}:${ch.id}`;
    if (downloads[key]) return;
    setDownloadingChId(ch.id);
    try {
      let remotePages: import("../types").PageItem[];
      try {
        remotePages = await getChapterPages(srcId, ch.id);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (isCloudflareSource(srcId) && msg.includes("verification")) {
          remotePages = await fetchPagesViaBgWebView(srcId, ch.id);
        } else {
          throw err;
        }
      }
      if (remotePages.length === 0) throw new Error("No pages found");
      const { pages, sizeBytes } = await downloadPagesToDisk(key, remotePages);
      await saveDownloadedChapter({
        key,
        sourceId: srcId,
        mangaId: details.id,
        mangaTitle: aniList?.title || details.title,
        coverUrl: aniList?.coverUrl || details.coverUrl,
        chapterId: ch.id,
        chapterTitle: ch.title,
        pages,
        sizeBytes,
        downloadedAt: Date.now(),
      });
    } catch (e) {
      Alert.alert(
        "Download failed",
        e instanceof Error ? e.message : "Could not download chapter pages."
      );
    } finally {
      setDownloadingChId(null);
    }
  }

  const displayTitle = aniList?.title || details?.title || manga.title;
  const displayCover = aniList?.coverUrl || details?.coverUrl || manga.coverUrl;
  const maxChapterCount = useMemo(
    () =>
      Math.max(
        0,
        ...(details?.sources?.map((s) => s.chapters.length) ?? [
          activeChapters.length,
        ])
      ),
    [details?.sources, activeChapters.length]
  );

  return (    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={onBack}
          style={[styles.iconBtn, { backgroundColor: colors.surface }]}
        >
          <ArrowLeft size={20} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }} />
        <TouchableOpacity
          onPress={() =>
            void Share.share({
              message: `${displayTitle}${details?.webUrl ? ` — ${details.webUrl}` : ""}`,
            })
          }
          style={[styles.iconBtn, { backgroundColor: colors.surface }]}
        >
          <Share2 size={18} color={colors.text} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setMoreSheetOpen(true)}
          style={[styles.iconBtn, { backgroundColor: colors.surface }]}
        >
          <MoreHorizontal size={18} color={colors.text} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : error || !details ? (
        <View style={styles.center}>
          <Text style={{ color: "#f87171", fontSize: 14, textAlign: "center" }}>
            {error ?? "Not found"}
          </Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <TouchableOpacity
              onPress={() => void load()}
              style={[styles.retryBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={{ color: colors.textOnAccent, fontWeight: "700" }}>
                Retry
              </Text>
            </TouchableOpacity>
            {manga.webUrl && (
              <TouchableOpacity
                onPress={() => { webViewParsedRef.current = null; setWebViewOpen(true); }}
                style={[styles.retryBtn, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, flexDirection: "row", alignItems: "center", gap: 6 }]}
              >
                <Globe size={15} color={colors.text} />
                <Text style={{ color: colors.text, fontWeight: "600" }}>
                  Open in WebView
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      ) : (
        <>
          <FlatList
            data={sortedChapters}
            keyExtractor={(item) => `${item.sourceId}:${item.id}`}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void load(true)}
                tintColor={colors.accent}
                colors={[colors.accent]}
              />
            }
            ListHeaderComponent={
              <View>
                <View style={styles.heroWrap}>
                  {displayCover ? (
                    <Image
                      source={{ uri: displayCover }}
                      style={styles.heroBg}
                      blurRadius={20}
                    />
                  ) : null}
                  <View
                    style={[
                      styles.scrim,
                      { backgroundColor: colors.bg + "CC" },
                    ]}
                  />

                  <View style={styles.hero}>
                    <View style={styles.heroRow}>
                      {displayCover ? (
                        <Image
                          source={{ uri: displayCover }}
                          style={[
                            styles.cover,
                            { backgroundColor: colors.surfaceAlt },
                          ]}
                        />
                      ) : null}
                      <View style={styles.heroMeta}>
                        <Text style={[styles.title, { color: colors.text }]}>
                          {displayTitle}
                        </Text>
                        {details.author && (
                          <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                            {details.author}
                          </Text>
                        )}
                        <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                          {[
                            details.status
                              ? details.status.charAt(0).toUpperCase() +
                                details.status.slice(1)
                              : null,
                            aniList?.averageScore != null
                              ? `AniList ${aniList.averageScore}%`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(", ")}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.actions}>
                      <TouchableOpacity
                        onPress={() =>
                          libraryEntry
                            ? setShelfSheetOpen(true)
                            : void addOrUpdateManga(details, "Reading")
                        }
                        style={[
                          styles.actionPill,
                          {
                            backgroundColor: libraryEntry
                              ? colors.accentSoft
                              : colors.surface,
                            borderColor: libraryEntry
                              ? colors.accent
                              : colors.border,
                          },
                        ]}
                      >
                        <Bookmark
                          size={14}
                          color={libraryEntry ? colors.accent : colors.text}
                        />
                        <Text
                          style={{
                            color: libraryEntry ? colors.accent : colors.text,
                            fontSize: 12,
                            fontWeight: "600",
                          }}
                        >
                          {libraryEntry ? "In library" : "Add"}
                        </Text>
                      </TouchableOpacity>

                      {aniList && (
                        <TouchableOpacity
                          onPress={() => void Linking.openURL(aniList.siteUrl)}
                          style={[
                            styles.actionPill,
                            {
                              backgroundColor: colors.surface,
                              borderColor: colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: colors.text,
                              fontSize: 12,
                              fontWeight: "600",
                            }}
                          >
                            Tracking
                          </Text>
                        </TouchableOpacity>
                      )}

                      {resumeChapter && (
                        <TouchableOpacity
                          onPress={() => void downloadChapter(resumeChapter)}
                          style={[
                            styles.actionPill,
                            {
                              backgroundColor: colors.surface,
                              borderColor: colors.border,
                            },
                          ]}
                        >
                          <Download size={14} color={colors.text} />
                          <Text
                            style={{
                              color: colors.text,
                              fontSize: 12,
                              fontWeight: "600",
                            }}
                          >
                            Download
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => setExpandedDesc((v) => !v)}
                    >
                      <Text
                        numberOfLines={expandedDesc ? undefined : 3}
                        style={[styles.desc, { color: colors.textSecondary }]}
                      >
                        {details.description}
                      </Text>
                      <Text style={{ color: colors.accent, fontSize: 12, fontWeight: "600", marginTop: 3 }}>
                        {expandedDesc ? "Less" : "More"}
                      </Text>
                    </TouchableOpacity>

                    {details.tags && details.tags.length > 0 && (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.tagRow}
                      >
                        {details.tags.map((tag) => (
                          <View
                            key={tag}
                            style={[
                              styles.tagChip,
                              {
                                backgroundColor: colors.surface,
                                borderColor: colors.border,
                              },
                            ]}
                          >
                            <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                              {tag}
                            </Text>
                          </View>
                        ))}
                      </ScrollView>
                    )}

                    {aniList?.animeAdaptation && (
                      <TouchableOpacity
                        onPress={() =>
                          void Linking.openURL(aniList.animeAdaptation!.siteUrl)
                        }
                        style={[
                          styles.animeRow,
                          {
                            backgroundColor: colors.surface,
                            borderColor: colors.border,
                          },
                        ]}
                      >
                        <Tv size={15} color={colors.accent} />
                        <Text
                          numberOfLines={1}
                          style={{ color: colors.text, fontSize: 13, fontWeight: "600", flex: 1 }}
                        >
                          Anime adaptation:{" "}
                          {aniList.animeAdaptation.episodes
                            ? `${aniList.animeAdaptation.episodes} episodes`
                            : aniList.animeAdaptation.title}
                        </Text>
                        <ChevronRight size={16} color={colors.textMuted} />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {activeSource && (
                  <View
                    style={[
                      styles.sourceBar,
                      { borderTopColor: colors.border, borderBottomColor: colors.border },
                    ]}
                  >
                    <Text style={{ color: colors.text, fontSize: 13, fontWeight: "600", flex: 1 }}>
                      Source: {activeSource.sourceName}, {activeSource.chapters.length} ch.
                    </Text>
                    {details.sources && details.sources.length > 1 && (
                      <TouchableOpacity
                        onPress={() => {
                          setPendingSourceId(activeSource.sourceId);
                          setSourceSheetOpen(true);
                        }}
                      >
                        <Text style={{ color: colors.accent, fontSize: 13, fontWeight: "700" }}>
                          Change
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                <View style={styles.chHeader}>
                  <Text style={[styles.chCount, { color: colors.text }]}>
                    {sortedChapters.length} chapters
                  </Text>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <TouchableOpacity
                      onPress={() => setJumpOpen((v) => !v)}
                      style={[
                        styles.sortBtn,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <Text style={{ color: colors.text, fontSize: 12, fontWeight: "600" }}>
                        Jump to
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setSortDesc((v) => !v)}
                      style={[
                        styles.sortBtn,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <ArrowUpDown size={13} color={colors.text} />
                      <Text style={{ color: colors.text, fontSize: 12, fontWeight: "600" }}>
                        {sortDesc ? "Newest" : "Oldest"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {jumpOpen && (
                  <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
                    <TextInput
                      value={jumpQuery}
                      onChangeText={setJumpQuery}
                      placeholder="Chapter number..."
                      placeholderTextColor={colors.textMuted}
                      keyboardType="numeric"
                      style={[
                        styles.jumpInput,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                          color: colors.text,
                        },
                      ]}
                    />
                  </View>
                )}
              </View>
            }
            renderItem={({ item }) => {
              const isRead = readSet.has(item.id);
              const hist = historyMap.get(item.id);
              const dlKey = `${item.sourceId || details.sourceId}:${details.id}:${item.id}`;
              const isDl = Boolean(downloads[dlKey]);
              const isBusy = downloadingChId === item.id;

              return (
                <TouchableOpacity
                  onPress={() => onOpenReader(details, item, activeChapters)}
                  onLongPress={() => setLongPressCh(item)}
                  style={[styles.chRow, { borderBottomColor: colors.border }]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text
                      numberOfLines={1}
                      style={{
                        color: isRead ? colors.textMuted : colors.text,
                        fontSize: 14,
                        fontWeight: isRead ? "400" : "600",
                      }}
                    >
                      {item.title}
                    </Text>
                    <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                      {hist
                        ? `page ${hist.page} of ${hist.totalPages}`
                        : isRead
                        ? "read"
                        : item.scanlator || "English"}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() => void downloadChapter(item)}
                    style={styles.chDlBtn}
                  >
                    {isBusy ? (
                      <ActivityIndicator size="small" color={colors.accent} />
                    ) : (
                      <Text
                        style={{
                          color: isDl ? colors.textMuted : colors.accent,
                          fontSize: 12,
                          fontWeight: "600",
                        }}
                      >
                        {isDl ? "Saved" : "Down"}
                      </Text>
                    )}
                  </TouchableOpacity>
                </TouchableOpacity>
              );
            }}
          />

          {resumeChapter && (
            <View
              style={[
                styles.pinnedBar,
                { backgroundColor: colors.bg, borderTopColor: colors.border },
              ]}
            >
              <TouchableOpacity
                onPress={() =>
                  onOpenReader(details, resumeChapter, activeChapters)
                }
                style={[styles.pinnedBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={[styles.pinnedText, { color: colors.textOnAccent }]}>
                  {libraryEntry?.lastReadChapterId ? "Resume " : "Read "}
                  {resumeChapter.title}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      )}

      <Modal
        visible={sourceSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSourceSheetOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setSourceSheetOpen(false)}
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
            <Text style={[styles.sheetTitle, { color: colors.text }]}>
              Change source
            </Text>
            {(details?.sources ?? []).map((src) => {
              const selected =
                (pendingSourceId ?? activeSource?.sourceId) === src.sourceId;
              const missing = Math.max(0, maxChapterCount - src.chapters.length);
              const isCur = activeSource?.sourceId === src.sourceId;
              return (
                <TouchableOpacity
                  key={src.sourceId}
                  onPress={() => setPendingSourceId(src.sourceId)}
                  style={[
                    styles.sourceOpt,
                    {
                      borderColor: selected ? colors.accent : colors.border,
                      backgroundColor: selected ? colors.accentSoft : colors.bg,
                    },
                  ]}
                >
                  <Text style={{ color: colors.text, fontSize: 14, fontWeight: "600", flex: 1 }}>
                    {src.sourceName}
                  </Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                    {src.chapters.length} ch.{" "}
                    {isCur ? "• Current" : missing > 0 ? `• ${missing} missing` : ""}
                  </Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              onPress={() => {
                if (pendingSourceId) setSelectedSourceId(pendingSourceId);
                setSourceSheetOpen(false);
              }}
              style={[styles.pinnedBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={[styles.pinnedText, { color: colors.textOnAccent }]}>
                Use source
              </Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={shelfSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setShelfSheetOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setShelfSheetOpen(false)}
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
            <Text style={[styles.sheetTitle, { color: colors.text }]}>
              Shelf
            </Text>
            {CATEGORIES.map((cat) => (
              <TouchableOpacity
                key={cat}
                onPress={() => {
                  if (details) void addOrUpdateManga(details, cat);
                  setShelfSheetOpen(false);
                }}
                style={styles.shelfRow}
              >
                <Text style={{ color: colors.text, fontSize: 15, flex: 1 }}>
                  {cat}
                </Text>
                {libraryEntry?.category === cat && (
                  <Check size={17} color={colors.accent} />
                )}
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              onPress={() => {
                void removeManga(manga.sourceId, manga.id);
                setShelfSheetOpen(false);
              }}
              style={[styles.removeBtn, { borderColor: colors.border }]}
            >
              <Text style={{ color: "#f87171", fontWeight: "600" }}>
                Remove from library
              </Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={moreSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setMoreSheetOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setMoreSheetOpen(false)}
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
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>
                More info
              </Text>
              <TouchableOpacity onPress={() => setMoreSheetOpen(false)}>
                <X size={18} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            {aniList && aniList.altTitles.length > 0 && (
              <View style={{ gap: 4 }}>
                <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: "700" }}>
                  Alternative titles
                </Text>
                <Text style={{ color: colors.text, fontSize: 13, lineHeight: 19 }}>
                  {aniList.altTitles.join(" • ")}
                </Text>
              </View>
            )}
            {details?.webUrl && (
              <TouchableOpacity
                onPress={() => void Linking.openURL(details.webUrl!)}
                style={[styles.pinnedBtn, { backgroundColor: colors.surfaceAlt }]}
              >
                <Text style={{ color: colors.text, fontWeight: "600" }}>
                  Open in browser
                </Text>
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={longPressCh !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setLongPressCh(null)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setLongPressCh(null)}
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
            <Text style={[styles.sheetTitle, { color: colors.text }]}>
              {longPressCh?.title}
            </Text>
            <TouchableOpacity
              onPress={() => {
                if (longPressCh && details) {
                  const isRead = readSet.has(longPressCh.id);
                  void markChapterRead(
                    details.sourceId,
                    details.id,
                    longPressCh.id,
                    !isRead,
                    longPressCh.title
                  );
                }
                setLongPressCh(null);
              }}
              style={styles.shelfRow}
            >
              <Text style={{ color: colors.text, fontSize: 15 }}>
                {longPressCh && readSet.has(longPressCh.id)
                  ? "Mark as unread"
                  : "Mark as read"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                if (longPressCh && details) {
                  const targetNum = longPressCh.chapterNumber ?? 0;
                  for (const ch of activeChapters) {
                    if ((ch.chapterNumber ?? 0) <= targetNum) {
                      void markChapterRead(
                        details.sourceId,
                        details.id,
                        ch.id,
                        true,
                        ch.title
                      );
                    }
                  }
                }
                setLongPressCh(null);
              }}
              style={styles.shelfRow}
            >
              <Text style={{ color: colors.accent, fontSize: 15, fontWeight: "600" }}>
                Mark previous as read
              </Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
      {dlBgTask && (
        <View style={{ width: 0, height: 0, opacity: 0, position: "absolute" }} pointerEvents="none">
          <WebView
            ref={dlBgRef}
            source={{ uri: dlBgTask.url }}
            javaScriptEnabled
            domStorageEnabled
            onLoadEnd={() => {
              dlBgRef.current?.injectJavaScript(`
                (function() {
                  var tries = 0;
                  function check() {
                    tries++;
                    var isCf = (document.title || "").indexOf("Just a moment") !== -1;
                    var imgs = document.querySelectorAll("img").length;
                    if (!isCf && imgs > 0) {
                      window.ReactNativeWebView.postMessage(JSON.stringify({
                        type: "cf_dl_pages",
                        html: document.documentElement.outerHTML
                      }));
                      return;
                    }
                    if (tries < 16) setTimeout(check, 450);
                  }
                  check();
                })();
                true;
              `);
            }}
            onMessage={(event: { nativeEvent: { data: string } }) => {
              try {
                const msg = JSON.parse(event.nativeEvent.data);
                if (msg?.type === "cf_dl_pages" && typeof msg.html === "string") {
                  const parsed = parseSourcePagesHtml(dlBgTask.sourceId, msg.html);
                  if (parsed.length > 0 && dlResolveRef.current) {
                    dlResolveRef.current(parsed);
                  }
                }
              } catch {}
            }}
          />
        </View>
      )}
      {bgWebViewActive && manga.webUrl && (
        <View style={{ width: 0, height: 0, opacity: 0, position: "absolute" }} pointerEvents="none">
          <WebView
            ref={bgWebViewRef}
            source={{ uri: manga.webUrl }}
            javaScriptEnabled
            domStorageEnabled
            onLoadEnd={() => {
              bgWebViewRef.current?.injectJavaScript(`
                (function() {
                  var tries = 0;
                  function check() {
                    tries++;
                    var isCf = (document.title || "").indexOf("Just a moment") !== -1;
                    var hasChapters = document.querySelectorAll('a[href*="/chapter"], a[href*="chapter-"]').length > 0;
                    if (!isCf && hasChapters) {
                      window.ReactNativeWebView.postMessage(JSON.stringify({
                        type: "cf_html",
                        html: document.documentElement.outerHTML
                      }));
                      return;
                    }
                    if (tries < 12) setTimeout(check, 450);
                  }
                  check();
                })();
                true;
              `);
            }}
            onMessage={(event: { nativeEvent: { data: string } }) => {
              try {
                const msg = JSON.parse(event.nativeEvent.data);
                if (msg?.type === "cf_html" && typeof msg.html === "string") {
                  const parsed = parseSourceDetailsHtml(manga.sourceId, manga.id, msg.html);
                  if (parsed && parsed.chapters.length > 0) {
                    if (bgTimeoutRef.current) {
                      clearTimeout(bgTimeoutRef.current);
                      bgTimeoutRef.current = null;
                    }
                    applyWebViewDetails(parsed);
                    setBgWebViewActive(false);
                  }
                }
              } catch {}
            }}
          />
        </View>
      )}
      <Modal
        visible={webViewOpen}
        animationType="slide"
        onRequestClose={() => {
          setWebViewOpen(false);
          if (webViewParsedRef.current) {
            setDetails(webViewParsedRef.current);
            setError(null);
            setLoading(false);
          } else {
            void load();
          }
        }}
      >
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <View style={[styles.topBar, { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
            <Text style={{ color: colors.text, fontWeight: "700", flex: 1 }}>
              Verify &amp; Close when loaded
            </Text>
            <TouchableOpacity
              onPress={() => {
                setWebViewOpen(false);
                if (webViewParsedRef.current) {
                  setDetails(webViewParsedRef.current);
                  setError(null);
                  setLoading(false);
                } else {
                  void load();
                }
              }}
            >
              <X size={20} color={colors.text} />
            </TouchableOpacity>
          </View>
          {manga.webUrl && (
            <WebView
              ref={webViewRef}
              source={{ uri: manga.webUrl }}
              style={{ flex: 1 }}
              javaScriptEnabled
              domStorageEnabled
              onLoadEnd={() => {
                if (!isCloudflareSource(manga.sourceId)) return;
                webViewRef.current?.injectJavaScript(`
                  (function() {
                    var tries = 0;
                    function check() {
                      tries++;
                      var isCf = (document.title || "").indexOf("Just a moment") !== -1;
                      var hasChapters = document.querySelectorAll('a[href*="/chapter"], a[href*="chapter-"]').length > 0;
                      if (!isCf && hasChapters) {
                        window.ReactNativeWebView.postMessage(JSON.stringify({
                          type: "cf_html",
                          html: document.documentElement.outerHTML
                        }));
                        return;
                      }
                      if (tries < 20) setTimeout(check, 500);
                    }
                    check();
                  })();
                  true;
                `);
              }}
              onMessage={(event: { nativeEvent: { data: string } }) => {
                try {
                  const msg = JSON.parse(event.nativeEvent.data);
                  if (msg?.type === "cf_html" && typeof msg.html === "string" && isCloudflareSource(manga.sourceId)) {
                    const parsed = parseSourceDetailsHtml(manga.sourceId, manga.id, msg.html);
                    if (parsed && parsed.chapters.length > 0) {
                      applyWebViewDetails(parsed);
                      setWebViewOpen(false);
                    }
                  }
                } catch {}
              }}
            />
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    gap: 10,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  retryBtn: { paddingHorizontal: 18, height: 42, borderRadius: 10, justifyContent: "center" },
  listContent: { paddingBottom: 92 },
  heroWrap: { position: "relative", overflow: "hidden" },
  heroBg: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    opacity: 0.35,
  },
  scrim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  hero: { padding: 16, gap: 12 },
  heroRow: { flexDirection: "row", gap: 14 },
  cover: { width: 104, height: 156, borderRadius: 8 },
  heroMeta: { flex: 1, justifyContent: "center", gap: 6 },
  title: { fontSize: 20, fontWeight: "700", lineHeight: 26 },
  actions: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  actionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
  },
  desc: { fontSize: 13, lineHeight: 19 },
  tagRow: { gap: 6 },
  tagChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  animeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
  },
  sourceBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  chHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  chCount: { fontSize: 15, fontWeight: "700" },
  sortBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
  },
  jumpInput: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  chRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  chDlBtn: { paddingHorizontal: 8, paddingVertical: 6 },
  pinnedBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  pinnedBtn: {
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  pinnedText: { fontSize: 15, fontWeight: "700" },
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
  sourceOpt: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  shelfRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
  },
  removeBtn: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});