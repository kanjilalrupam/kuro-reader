import { hasLocalPages } from "../storage/downloader";
import { Image as CachedImage } from "expo-image";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  AppState,
  useWindowDimensions,
  ScrollView,
  FlatList,
  Image,
  Modal,
  PanResponder,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  List,
  RotateCcw,
  Settings,
  X,
} from "lucide-react-native";
import { ChapterWebView } from "../components/ChapterWebView";
import { getChapterPages, getChapterWebUrl, getMangaDetails, isCloudflareSource } from "../sources/unified";
import {
  mangaKey,
  useDownloads,
  useHistory,
  useHistoryPaused,
  useLibrary,
  useReaderSettings,
} from "../storage/store";
import { DARK_COLORS } from "../theme";
import type { Chapter, FitMode, MangaItem, PageItem, ReadingMode } from "../types";

interface Props {
  manga: MangaItem;
  chapter: Chapter;
  initialChapters?: Chapter[];
  onBack: () => void;
  onChangeChapter: (chapter: Chapter) => void;
}


const TAP_HINT_KEY = "kuro.mobile.tapHintShown.v1";

const WebtoonPage = React.memo(function WebtoonPage({
  ratios,
  item,
  fitMode,
}: {
  ratios: Map<string, number>;
  item: PageItem;
  fitMode: FitMode;
}) {
  const { width: SCREEN_W, height: SCREEN_H } = useWindowDimensions();
  const [ratio, setRatio] = useState(() => ratios.get(item.url) ?? 1.42);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  if (failed) {
    return (
      <View style={[styles.failedBox, { width: SCREEN_W, height: SCREEN_W * ratio }]}>
        <Text style={{ color: "#A8A8B3", fontSize: 13 }}>Page failed to load</Text>
        <TouchableOpacity
          onPress={() => {
            setFailed(false);
            setRetryKey((k) => k + 1);
          }}
          style={styles.retryPageBtn}
        >
          <RotateCcw size={14} color="#ECECEE" />
          <Text style={{ color: "#ECECEE", fontSize: 13, fontWeight: "600" }}>
            Retry
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <Image
      key={retryKey}
      source={{ uri: item.url, headers: item.headers }}
      onLoad={(e) => {
        const src = e.nativeEvent?.source;
        if (src && src.width > 0 && src.height > 0) {
          ratios.set(item.url, src.height / src.width);
          setRatio(src.height / src.width);
        }
      }}
      onError={() => setFailed(true)}
      style={
        fitMode === "height"
          ? { width: SCREEN_W, height: SCREEN_H }
          : { width: SCREEN_W, height: SCREEN_W * ratio }
      }
      resizeMode="contain"
    />
  );
});

export function ReaderScreen({
  manga,
  chapter,
  initialChapters,
  onBack,
  onChangeChapter,
}: Props) {
  const colors = DARK_COLORS;
  const { width: SCREEN_W, height: SCREEN_H } = useWindowDimensions();
  const { settings, updateSettings } = useReaderSettings();
  const { items: historyItems, loaded: historyReady, recordProgress } = useHistory();
  const { paused: historyPaused } = useHistoryPaused();
  const { markChapterRead } = useLibrary();
  const { downloads, loaded: downloadsReady } = useDownloads();

  const seriesIdKey = mangaKey(manga.sourceId, manga.id);
  const activeMode: ReadingMode =
    settings.perSeriesMode?.[seriesIdKey] ?? settings.readingMode;
  const fitMode: FitMode = settings.fitMode ?? "width";

  const [chapters, setChapters] = useState<Chapter[]>(initialChapters ?? []);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [currentPage, setCurrentPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [webViewOpen, setWebViewOpen] = useState(false);
  const [preview, setPreview] = useState<number | null>(null);
  const [reload, setReload] = useState(0);
  const [finished, setFinished] = useState(false);
  const [failedPage, setFailedPage] = useState<number | null>(null);
  const [hudVisible, setHudVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const [chapterSearch, setChapterSearch] = useState("");
  const [dimmer, setDimmer] = useState<0 | 0.25 | 0.45>(0);
  const [resumeToast, setResumeToast] = useState<string | null>(null);
  const [tapHintVisible, setTapHintVisible] = useState(false);

  const hudOpacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const fade = Animated.timing(hudOpacity, {
      toValue: hudVisible ? 1 : 0, duration: 140, useNativeDriver: true,
    });
    fade.start();
    return () => fade.stop();
  }, [hudVisible, hudOpacity]);

  // The vertical list already mounts ahead. Warm just one remote page in paged mode.
  useEffect(() => {
    const next = pages[currentPage + 1];
    if (activeMode === "webtoon" || !next || !/^https?:/.test(next.url)) return;
    const timer = setTimeout(() => {
      void CachedImage.prefetch(next.url, { headers: next.headers, cachePolicy: "disk" }).catch(() => {});
    }, 180);
    return () => clearTimeout(timer);
  }, [activeMode, currentPage, pages]);

  const flatListRef = useRef<FlatList<PageItem> | null>(null);
  const scrubberWidthRef = useRef(SCREEN_W - 88);
  const latestPageRef = useRef(0);
  const pagesLenRef = useRef(0);
  const historyRef = useRef(historyItems);
  historyRef.current = historyItems;
  latestPageRef.current = currentPage;
  pagesLenRef.current = pages.length;

  const savedPage = useRef(-1);
  const flushProgress = useCallback(() => {
    const total = pagesLenRef.current;
    if (total === 0 || historyPaused || savedPage.current === latestPageRef.current) return;
    savedPage.current = latestPageRef.current;
    void recordProgress({
      sourceId: manga.sourceId,
      mangaId: manga.id,
      mangaTitle: manga.title,
      coverUrl: manga.coverUrl,
      coverHeaders: manga.coverHeaders,
      chapterId: chapter.id,
      chapterTitle: chapter.title,
      page: latestPageRef.current + 1,
      totalPages: total,
    }).catch(() => { savedPage.current = -1; });
  }, [
    historyPaused,
    manga.sourceId,
    manga.id,
    manga.title,
    manga.coverUrl,
    manga.coverHeaders,
    chapter.id,
    chapter.title,
    recordProgress,
  ]);

  const targetPage = useRef<number | null>(null);
  const scrollAttempts = useRef(0);
  const retryScroll = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (retryScroll.current) clearTimeout(retryScroll.current);
  }, []);

  const jumpToPage = useCallback(
    (index: number, animated = false) => {
      if (pagesLenRef.current === 0) return;
      const clamped = Math.max(0, Math.min(pagesLenRef.current - 1, index));
      setFinished(false);
      setCurrentPage(clamped);
      latestPageRef.current = clamped;
      if (activeMode === "webtoon" && flatListRef.current) {
        scrollAttempts.current = 0;
        targetPage.current = clamped;
        try {
          flatListRef.current.scrollToIndex({
            index: clamped,
            animated,
            viewPosition: 0,
          });
        } catch {
          // handled by onScrollToIndexFailed
        }
      }
    },
    [activeMode]
  );

  useEffect(() => {
    if (activeMode === "webtoon") return;
    AsyncStorage.getItem(TAP_HINT_KEY)
      .then((v) => {
        if (!v) {
          setTapHintVisible(true);
          void AsyncStorage.setItem(TAP_HINT_KEY, "1");
        }
      })
      .catch(() => {});
  }, [activeMode]);

  const chSrc = chapter.sourceId || manga.sourceId;
  const chapterWebUrl = useMemo(() => getChapterWebUrl(chSrc, chapter.id), [chSrc, chapter.id]);

  const applyLoadedPages = useCallback(
    (pageList: PageItem[]) => {
      if (!pageList.length) { setError("No pages available for this chapter."); return; }
      setPages(pageList);
      pagesLenRef.current = pageList.length;
      const saved = historyRef.current.find(
        (h) => h.sourceId === manga.sourceId && h.chapterId === chapter.id && h.mangaId === manga.id
      );
      if (saved && saved.page > 1 && pageList.length > 1) {
        const resumeIdx =
          Math.min(saved.page, pageList.length) - 1;
        setCurrentPage(resumeIdx);
        latestPageRef.current = resumeIdx;
        setResumeToast(`Resumed at page ${resumeIdx + 1}`);
      }
    },
    [chapter.id, manga.id, manga.sourceId]
  );

  // Store notifications replace the downloads object on every page save.
  // Read a snapshot once when opening or retrying a chapter.
  const downloadsRef = useRef(downloads);
  downloadsRef.current = downloads;
  useEffect(() => {
    if (!historyReady || !downloadsReady) return;
    let active = true;
    setLoading(true);
    setError(null);
    setCurrentPage(0);
    setResumeToast(null);

    const dlKey = `${chSrc}:${manga.id}:${chapter.id}`;
    const offline = downloadsRef.current[dlKey];


    const request = offline?.pages.length ? Promise.resolve(offline.pages) : getChapterPages(chSrc, chapter.id, reload > 0);
    if (!initialChapters?.length) {
      void getMangaDetails(manga.sourceId, manga.id, undefined, { chapterId: chapter.id })
        .then(details => {
          const edition = details.sources?.find(src => src.chapters.some(ch => ch.id === chapter.id));
          if (active) setChapters(edition?.chapters ?? details.chapters);
        })
        .catch(() => {});
    }
    let timeout: ReturnType<typeof setTimeout>;
    const deadline = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error("The source took too long to respond.")), 20000);
    });
    Promise.race([request, deadline])
      .then((pageList) => {
        if (!active) return;
        if (!pageList.length && chapterWebUrl) setWebViewOpen(true);
        applyLoadedPages(pageList);
      })
      .catch((e) => {
        if (!active) return;
        const msg = e instanceof Error ? e.message : "Failed to load pages";
        if (isCloudflareSource(chSrc) && chapterWebUrl && msg.includes("verification")) {
          setError("This chapter needs to be opened in the source browser.");
          setWebViewOpen(true);
        } else {
          setError(msg);
        }
      })
      .finally(() => {
        clearTimeout(timeout);
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [manga.sourceId, manga.id, chapter.id, chSrc, chapterWebUrl, initialChapters, historyReady, downloadsReady, reload, applyLoadedPages]);

  useEffect(() => {
    if (!resumeToast) return;
    const t = setTimeout(() => setResumeToast(null), 2400);
    return () => clearTimeout(t);
  }, [resumeToast]);

  useEffect(() => {
    if (activeMode === "webtoon" && !loading && pages.length) {
      jumpToPage(latestPageRef.current);
    }
  }, [loading, activeMode, pages.length, jumpToPage, SCREEN_W, fitMode]);

  const ordered = useMemo(
    () =>
      [...chapters].sort(
        (a, b) => (a.chapterNumber ?? 0) - (b.chapterNumber ?? 0)
      ),
    [chapters]
  );

  const filteredChapters = useMemo(() => {
    if (!chapterSearch.trim()) return ordered;
    return ordered.filter(
      (c) =>
        c.title.toLowerCase().includes(chapterSearch.trim().toLowerCase()) ||
        String(c.chapterNumber ?? "").includes(chapterSearch.trim())
    );
  }, [ordered, chapterSearch]);

  const chIdx = ordered.findIndex((c) => c.id === chapter.id);
  const prevCh = chIdx > 0 ? ordered[chIdx - 1] : null;
  const nextCh =
    chIdx >= 0 && chIdx < ordered.length - 1 ? ordered[chIdx + 1] : null;
  const nextChDownloaded = nextCh
    ? hasLocalPages(
        downloads[`${nextCh.sourceId || manga.sourceId}:${manga.id}:${nextCh.id}`]
      )
    : false;

  useEffect(() => {
    if (pages.length === 0) return;
    void markChapterRead(
      manga.sourceId,
      manga.id,
      chapter.id,
      true,
      chapter.title
    );
  }, [pages.length, manga.sourceId, manga.id, chapter.id, chapter.title, markChapterRead]);

  useEffect(() => {
    if (pages.length === 0) return;
    const timer = setTimeout(flushProgress, 500);
    return () => clearTimeout(timer);
  }, [pages.length, currentPage, flushProgress]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background" || state === "inactive") {
        flushProgress();
      }
    });
    return () => {
      sub.remove();
      flushProgress();
    };
  }, [flushProgress]);

  const scrubberResponder = useMemo(() => {
    const pageAt = (x: number) => Math.round(
      Math.max(0, Math.min(1, x / Math.max(1, scrubberWidthRef.current))) *
      Math.max(0, pagesLenRef.current - 1)
    );
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: e => setPreview(pageAt(e.nativeEvent.locationX)),
      onPanResponderMove: e => setPreview(pageAt(e.nativeEvent.locationX)),
      onPanResponderTerminate: () => setPreview(null),
      onPanResponderRelease: e => {
        jumpToPage(pageAt(e.nativeEvent.locationX));
        setPreview(null);
      },
    });
  }, [jumpToPage]);

  function handlePageTap(x: number) {
    if (tapHintVisible) {
      setTapHintVisible(false);
      return;
    }
    if (settingsOpen) {
      setSettingsOpen(false);
      return;
    }
    if (activeMode === "webtoon") {
      setHudVisible((v) => !v);
      return;
    }
    const isRtl = activeMode === "single-rtl";
    if (x < SCREEN_W * 0.33) {
      if (isRtl) {
        if (currentPage < pages.length - 1) setCurrentPage((p) => p + 1);
        else { setFinished(true); setHudVisible(true); }
      } else {
        if (currentPage > 0) setCurrentPage((p) => p - 1);
        else if (prevCh) {
          flushProgress();
          onChangeChapter(prevCh);
        }
      }
    } else if (x > SCREEN_W * 0.67) {
      if (isRtl) {
        if (currentPage > 0) setCurrentPage((p) => p - 1);
        else if (prevCh) {
          flushProgress();
          onChangeChapter(prevCh);
        }
      } else {
        if (currentPage < pages.length - 1) setCurrentPage((p) => p + 1);
        else { setFinished(true); setHudVisible(true); }
      }
    } else {
      setHudVisible((v) => !v);
    }
  }

  const swipe = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > 48) handlePageTap(g.dx < 0 ? SCREEN_W : 0);
    },
  });
  const shownPage = preview ?? currentPage;
  const progressPct = pages.length > 1 ? shownPage / (pages.length - 1) * 100 : 0;
  const readerBg = settings.oledBlack ? "#000000" : "#121214";

  // Keep measured strip heights when FlatList recycles pages within this chapter.
  const ratios = useMemo(() => new Map<string, number>(), [pages]);
  const renderStrip = useCallback(({ item }: { item: PageItem }) => (
    <TouchableOpacity activeOpacity={1} onPress={() => setHudVisible(v => !v)}>
      <WebtoonPage item={item} fitMode={fitMode} ratios={ratios} />
    </TouchableOpacity>
  ), [fitMode, ratios]);

  // Page counters and scrubber previews change independently of the list.
  const strips = useMemo(() => (
    <FlatList
      ref={flatListRef}
      data={pages}
      initialNumToRender={2}
      maxToRenderPerBatch={2}
      updateCellsBatchingPeriod={24}
      windowSize={5}
      removeClippedSubviews
      keyExtractor={(item) => String(item.index)}
      maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
      onScrollBeginDrag={() => {
        targetPage.current = null;
        setHudVisible(false);
      }}
      onContentSizeChange={() => {
        // Newly decoded strips can resize above the requested page.
        const index = targetPage.current;
        if (index !== null && scrollAttempts.current < 16) {
          flatListRef.current?.scrollToIndex({ index, animated: false });
        }
      }}
      onScrollToIndexFailed={({ index, averageItemLength }) => {
        if (scrollAttempts.current++ >= 16) return;
        if (retryScroll.current) clearTimeout(retryScroll.current);
        flatListRef.current?.scrollToOffset({ offset: averageItemLength * index, animated: false });
        retryScroll.current = setTimeout(() => {
          if (targetPage.current === index) flatListRef.current?.scrollToIndex({ index, animated: false });
        }, 160);
      }}
      onViewableItemsChanged={({ viewableItems }) => {
        const first = viewableItems[0]?.index;
        if (first == null) return;
        if (targetPage.current !== null) return;
        setCurrentPage(first);
      }}
      viewabilityConfig={{ viewAreaCoveragePercentThreshold: 20 }}
      renderItem={renderStrip}
      ListFooterComponent={
        <View style={[styles.endFooter, { backgroundColor: readerBg }]}>
          <Text style={styles.endLabel}>{chapter.title} finished</Text>
          {nextCh && (
            <Text style={styles.endNextSub}>
              Next: {nextCh.title}
              {nextChDownloaded ? ", downloaded" : ""}
            </Text>
          )}
          {nextCh && (
            <TouchableOpacity
              onPress={() => {
                flushProgress();
                onChangeChapter(nextCh);
              }}
              style={[styles.endNextBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={[styles.endBtnText, { color: colors.textOnAccent }]}>
                Read {nextCh.title}
              </Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={onBack} style={styles.endBackBtn}>
            <Text style={{ color: "#A8A8B3", fontSize: 13, fontWeight: "600" }}>
              Go back
            </Text>
          </TouchableOpacity>
        </View>
      }
    />
  ), [pages, renderStrip, readerBg, chapter.title, nextCh, nextChDownloaded, flushProgress,
      onChangeChapter, onBack, colors.accent, colors.textOnAccent]);

  return (
    <View style={[styles.container, { backgroundColor: readerBg }]}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={styles.loadingText}>Loading pages...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.endLabel}>Couldn’t open chapter</Text>
          <Text style={styles.errorText}>{error}</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <TouchableOpacity onPress={() => setReload(v => v + 1)} style={styles.errorBackBtn}>
              <Text style={styles.errorBackText}>Retry</Text>
            </TouchableOpacity>
            {isCloudflareSource(chSrc) && chapterWebUrl && (
              <TouchableOpacity
                onPress={() => setWebViewOpen(true)}
                style={[styles.errorBackBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={[styles.errorBackText, { color: colors.textOnAccent }]}>
                  Open in WebView
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      ) : finished && activeMode !== "webtoon" ? (
        <View style={styles.center}>
          <Text style={styles.endLabel}>{chapter.title} finished</Text>
          {nextCh && <TouchableOpacity style={[styles.endNextBtn, { backgroundColor: colors.accent }]} onPress={() => onChangeChapter(nextCh)}>
            <Text numberOfLines={1} style={[styles.endBtnText, { color: colors.textOnAccent }]}>Read {nextCh.title}</Text>
          </TouchableOpacity>}
          <TouchableOpacity style={styles.endBackBtn} onPress={() => setFinished(false)}>
            <Text style={styles.errorBackText}>Return to last page</Text>
          </TouchableOpacity>
        </View>
      ) : activeMode === "webtoon" ? (
        strips
      ) : (
        <TouchableOpacity
          activeOpacity={1}
          onPress={(e) => handlePageTap(e.nativeEvent.locationX)}
          {...swipe.panHandlers}
          style={styles.singleWrap}
        >
          {failedPage === currentPage ? (
            <TouchableOpacity style={styles.retryPageBtn} onPress={() => setFailedPage(null)}>
              <RotateCcw size={18} color="white" /><Text style={styles.errorBackText}>Retry page</Text>
            </TouchableOpacity>
          ) : pages[currentPage] && (
            <CachedImage
              cachePolicy="memory-disk"
              key={currentPage}
              onError={() => setFailedPage(currentPage)}
              source={{
                uri: pages[currentPage].url,
                headers: pages[currentPage].headers,
              }}
              style={styles.singleImg}
              contentFit="contain"
            />
          )}
        </TouchableOpacity>
      )}

      {dimmer > 0 && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: `rgba(0,0,0,${dimmer})` },
          ]}
        />
      )}

      {/* First-use Tap Zones Guide */}
      {tapHintVisible && (
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setTapHintVisible(false)}
          style={styles.tapGuide}
        >
          <View style={styles.tapZone}>
            <Text style={styles.tapZoneText}>
              {activeMode === "single-rtl" ? "Next" : "Previous"}
            </Text>
          </View>
          <View style={[styles.tapZone, styles.tapZoneMid]}>
            <Text style={styles.tapZoneText}>Controls</Text>
          </View>
          <View style={styles.tapZone}>
            <Text style={styles.tapZoneText}>
              {activeMode === "single-rtl" ? "Previous" : "Next"}
            </Text>
          </View>
        </TouchableOpacity>
      )}

      {/* Auto-Resume Toast with Start Over */}
      {resumeToast && (
        <View style={styles.resumeToast}>
          <Text style={styles.resumeToastText}>{resumeToast}</Text>
          <TouchableOpacity
            onPress={() => {
              setResumeToast(null);
              jumpToPage(0, false);
            }}
          >
            <Text style={{ color: colors.accent, fontSize: 12, fontWeight: "700" }}>
              Start over
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {!hudVisible && settings.showPageNumber && pages.length > 0 && (
        <View pointerEvents="none" style={styles.floatingPill}>
          <Text style={styles.floatingPillText}>
            {currentPage + 1} / {pages.length}
          </Text>
        </View>
      )}

      <Animated.View pointerEvents={hudVisible ? "auto" : "none"} accessibilityElementsHidden={!hudVisible}
        importantForAccessibility={hudVisible ? "auto" : "no-hide-descendants"} style={[styles.topHud, { opacity: hudOpacity }]}>
          <TouchableOpacity
            onPress={() => {
              flushProgress();
              onBack();
            }}
            accessibilityLabel="Back"
            style={styles.hudIconBtn}
          >
            <ArrowLeft size={19} color="#ECECEE" />
          </TouchableOpacity>

          <View style={{ flex: 1, alignItems: "center", gap: 3 }}>
            <Text numberOfLines={1} style={styles.hudTitle}>{manga.title}</Text>
            <Text numberOfLines={1} style={styles.hudChapter}>{chapter.title}</Text>
          </View>

          <TouchableOpacity
            accessibilityLabel="Reader settings"
            onPress={() => setSettingsOpen(true)}
            style={styles.hudIconBtn}
          >
            <Settings size={18} color="#ECECEE" />
          </TouchableOpacity>
      </Animated.View>

      {!finished && pages.length > 0 && !loading && !error && (
        <Animated.View pointerEvents={hudVisible ? "auto" : "none"} accessibilityElementsHidden={!hudVisible}
          importantForAccessibility={hudVisible ? "auto" : "no-hide-descendants"} style={[styles.bottomHud, { opacity: hudOpacity }]}>
          {preview !== null && <Text style={styles.preview}>Page {preview + 1} of {pages.length}</Text>}
          <View style={styles.scrubberRow}>
            <Text style={styles.pageNum}>{shownPage + 1}</Text>
            <View
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel="Page"
              accessibilityValue={{ min: 1, max: pages.length, now: shownPage + 1 }}
              accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
              onAccessibilityAction={e => jumpToPage(currentPage + (e.nativeEvent.actionName === "increment" ? 1 : -1))}
              style={styles.scrubberHitArea}
              onLayout={(e) => {
                scrubberWidthRef.current = e.nativeEvent.layout.width;
              }}
              {...scrubberResponder.panHandlers}
            >
              <View pointerEvents="none" style={styles.scrubberTrack}>
                <View
                  style={[
                    styles.scrubberFill,
                    { backgroundColor: colors.accent, width: `${progressPct}%` },
                  ]}
                />
                <View
                  style={[
                    styles.scrubberThumb,
                    {
                      borderColor: colors.accent,
                      left: `${progressPct}%`, marginLeft: -9,
                    },
                  ]}
                />
              </View>
            </View>
            <Text style={styles.pageNum}>{pages.length}</Text>
          </View>

          <View style={styles.bottomRow}>
            <TouchableOpacity
              disabled={!prevCh}
              onPress={() => {
                if (prevCh) {
                  flushProgress();
                  onChangeChapter(prevCh);
                }
              }}
              style={[styles.chNavBtn, !prevCh && styles.disabled]}
            >
              <ChevronLeft size={16} color="#ECECEE" />
              <Text style={styles.chNavText}>Previous</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => { setChapterSearch(""); setChaptersOpen(true); }}
              style={styles.chListBtn}
            >
              <List size={15} color="#ECECEE" />
              <Text style={styles.chNavText}>Chapters</Text>
            </TouchableOpacity>

            <TouchableOpacity
              disabled={!nextCh}
              onPress={() => {
                if (nextCh) {
                  flushProgress();
                  onChangeChapter(nextCh);
                }
              }}
              style={[
                styles.chNavBtn,
                { backgroundColor: colors.accent },
                !nextCh && styles.disabled,
              ]}
            >
              <Text style={[styles.chNavText, { color: colors.textOnAccent }]}>
                Next
              </Text>
              <ChevronRight size={16} color={colors.textOnAccent} />
            </TouchableOpacity>
          </View>
        </Animated.View>
      )}

      {webViewOpen && chapterWebUrl && (
        <ChapterWebView
          url={chapterWebUrl}
          sourceId={chSrc}
          onReady={loadedPages => {
            applyLoadedPages(loadedPages);
            setError(null);
            setLoading(false);
            setWebViewOpen(false);
          }}
          onCancel={() => {
            setWebViewOpen(false);
            setError("No chapter pages were ready. Open the source to read there or try again.");
          }}
        />
      )}
      {/* Reader Settings Bottom Sheet */}
      <Modal
        visible={settingsOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSettingsOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setSettingsOpen(false)}
          style={styles.sheetBackdrop}
        >
          <ScrollView style={{ maxHeight: "90%", flexGrow: 0 }} contentContainerStyle={styles.settingsSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.settingsHeader}>
              <Text style={styles.settingsTitle}>Reader settings</Text>
              <TouchableOpacity onPress={() => setSettingsOpen(false)}>
                <X size={18} color="#A8A8B3" />
              </TouchableOpacity>
            </View>

            <Text style={styles.settingsLabel}>Mode (saved for this series)</Text>
            <View style={styles.modeRow}>
              {(
                [
                  ["webtoon", "Vertical"],
                  ["single-rtl", "Right to left"],
                  ["single-ltr", "Left to right"],
                ] as Array<[ReadingMode, string]>
              ).map(([k, label]) => {
                const active = activeMode === k;
                return (
                  <TouchableOpacity
                    key={k}
                    onPress={() =>
                      void updateSettings({
                        perSeriesMode: {
                          ...(settings.perSeriesMode ?? {}),
                          [seriesIdKey]: k,
                        },
                      })
                    }
                    style={[
                      styles.modeChip,
                      active && { backgroundColor: colors.accent, borderColor: colors.accent },
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeChipText,
                        active && { color: colors.textOnAccent },
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.settingsLabel}>Fit</Text>
            <View style={styles.modeRow}>
              {(
                [
                  ["width", "Width"],
                  ["height", "Height"],
                  ["original", "Original"],
                ] as Array<[FitMode, string]>
              ).map(([k, label]) => {
                const active = fitMode === k;
                return (
                  <TouchableOpacity
                    key={k}
                    onPress={() => void updateSettings({ fitMode: k })}
                    style={[
                      styles.modeChip,
                      active && { backgroundColor: colors.accent, borderColor: colors.accent },
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeChipText,
                        active && { color: colors.textOnAccent },
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.settingsLabel}>Page brightness</Text>
            <View style={styles.modeRow}>
              {(
                [
                  [0, "100%"],
                  [0.25, "75%"],
                  [0.45, "55%"],
                ] as Array<[0 | 0.25 | 0.45, string]>
              ).map(([val, label]) => {
                const active = dimmer === val;
                return (
                  <TouchableOpacity
                    key={label}
                    onPress={() => setDimmer(val)}
                    style={[
                      styles.modeChip,
                      active && { backgroundColor: colors.accent, borderColor: colors.accent },
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeChipText,
                        active && { color: colors.textOnAccent },
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {[
              {
                label: "Show page number",
                value: settings.showPageNumber,
                onChange: (v: boolean) => void updateSettings({ showPageNumber: v }),
              },
              {
                label: "Pure black background",
                value: Boolean(settings.oledBlack),
                onChange: (v: boolean) => void updateSettings({ oledBlack: v }),
              },
              {
                label: "Keep screen on",
                value: Boolean(settings.keepScreenOn),
                onChange: (v: boolean) => void updateSettings({ keepScreenOn: v }),
              },
              {
                label: "Volume keys turn pages",
                value: Boolean(settings.volumeKeys),
                onChange: (v: boolean) => void updateSettings({ volumeKeys: v }),
              },
              {
                label: "Lock orientation",
                value: Boolean(settings.lockOrientation),
                onChange: (v: boolean) => void updateSettings({ lockOrientation: v }),
              },
            ].map((t) => (
              <View key={t.label} style={styles.toggleRow}>
                <Text style={{ color: "#ECECEE", fontSize: 14 }}>{t.label}</Text>
                <Switch
                  thumbColor="#FFFFFF"
                  value={t.value}
                  onValueChange={t.onChange}
                  trackColor={{ true: colors.accent, false: "#2C2C33" }}
                />
              </View>
            ))}
          </ScrollView>
        </TouchableOpacity>
      </Modal>

      {/* Chapter Picker Bottom Sheet */}
      <Modal
        visible={chaptersOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setChaptersOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setChaptersOpen(false)}
          style={styles.sheetBackdrop}
        >
          <TouchableOpacity activeOpacity={1} style={styles.chaptersSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.settingsHeader}>
              <Text style={styles.settingsTitle}>Chapters</Text>
              <TextInput
                value={chapterSearch}
                onChangeText={setChapterSearch}
                placeholder="Jump to number"
                placeholderTextColor="#747480"
                keyboardType="numeric"
                style={styles.chJumpInput}
              />
            </View>
            <FlatList
              key={chapterSearch || "all"}
              data={filteredChapters}
              initialScrollIndex={chapterSearch ? 0 : Math.max(0, chIdx - 2)}
              getItemLayout={(_, index) => ({ length: 56, offset: 56 * index, index })}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={<Text style={styles.settingsLabel}>{chapterSearch ? "No matching chapters" : "Chapter list unavailable"}</Text>}
              keyExtractor={(c) => c.id}
              style={{ maxHeight: SCREEN_H * 0.5 }}
              renderItem={({ item }) => {
                const isCur = item.id === chapter.id;
                const saved = hasLocalPages(downloads[`${item.sourceId || manga.sourceId}:${manga.id}:${item.id}`]);
                return (
                  <TouchableOpacity
                    onPress={() => {
                      setChaptersOpen(false);
                      if (!isCur) {
                        flushProgress();
                        onChangeChapter(item);
                      }
                    }}
                    style={[
                      styles.chRow,
                      isCur && { backgroundColor: "rgba(184,165,255,0.16)" },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.chRowTitle,
                        isCur && { color: colors.accent, fontWeight: "700" },
                      ]}
                    >
                      {item.title}
                    </Text>
                    {saved && !isCur && <Text style={{ color: colors.accent, fontSize: 12 }}>Offline</Text>}
                    {isCur && (
                      <Text style={{ color: colors.accent, fontSize: 11, fontWeight: "700" }}>
                        Current, page {currentPage + 1}
                      </Text>
                    )}
                  </TouchableOpacity>
                );
              }}
            />
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  loadingText: { color: "#A8A8B3", fontSize: 13 },
  errorText: { color: "#fca5a5", fontSize: 14, textAlign: "center" },
  errorBackBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 10, backgroundColor: "#26262C" },
  errorBackText: { color: "#ECECEE", fontSize: 13, fontWeight: "600" },
  singleWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
  singleImg: { width: "100%", height: "100%" },
  failedBox: {
    backgroundColor: "#1C1C20",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  retryPageBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#2C2C33",
  },
  tapGuide: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    flexDirection: "row",
    backgroundColor: "rgba(0,0,0,0.55)",
    zIndex: 50,
  },
  tapZone: { flex: 1, alignItems: "center", justifyContent: "center" },
  tapZoneMid: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
  },
  tapZoneText: { color: "#ECECEE", fontSize: 15, fontWeight: "700" },
  topHud: {
    position: "absolute",
    top: 12,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: "rgba(21,20,33,0.95)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  hudIconBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  hudChapter: { fontSize: 13, color: "#C6BEDC" },
  hudTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  resumeToast: {
    position: "absolute",
    top: 88,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(28,28,32,0.95)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  resumeToastText: { color: "#ECECEE", fontSize: 12, fontWeight: "600" },
  bottomHud: {
    position: "absolute",
    bottom: 12,
    left: 12,
    right: 12,
    borderRadius: 24,
    backgroundColor: "rgba(21,20,33,0.97)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 14,
    paddingBottom: 12,
    paddingTop: 3,
  },
  preview: { color: "#CCBBFF", fontWeight: "700", textAlign: "center", paddingTop: 10 },
  scrubberRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  pageNum: { color: "#A8A8B3", fontSize: 12, fontWeight: "600", minWidth: 26, textAlign: "center" },
  scrubberHitArea: { flex: 1, height: 48, justifyContent: "center" },
  scrubberTrack: {
    height: 4,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 999,
    justifyContent: "center",
  },
  scrubberFill: { height: 4, borderRadius: 999 },
  scrubberThumb: {
    position: "absolute",
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#FFFFFF",
    borderWidth: 2.5,
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  chNavBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flex: 1, justifyContent: "center",
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  chListBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1, justifyContent: "center",
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  chNavText: { color: "#ECECEE", fontSize: 12, fontWeight: "700" },
  disabled: { opacity: 0.35 },
  floatingPill: {
    position: "absolute",
    bottom: 16,
    right: 16,
    backgroundColor: "rgba(18,18,20,0.82)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  floatingPillText: { color: "#ECECEE", fontSize: 11, fontWeight: "600" },
  sheetBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" },
  settingsSheet: {
    backgroundColor: "#1C1C20",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    paddingBottom: 28,
    gap: 12,
  },
  chaptersSheet: {
    backgroundColor: "#1C1C20",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    paddingBottom: 26,
    gap: 10,
  },
  sheetHandle: { width: 38, height: 4, borderRadius: 2, backgroundColor: "#3f3f46", alignSelf: "center" },
  settingsHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  settingsTitle: { color: "#ECECEE", fontSize: 20, fontWeight: "700" },
  settingsLabel: { color: "#A8A8B3", fontSize: 12, fontWeight: "600" },
  modeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  modeChip: {
    flexGrow: 1, alignItems: "center", justifyContent: "center", minHeight: 44,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#26262C",
    borderWidth: 1,
    borderColor: "#2C2C33",
  },
  modeChipText: { color: "#A8A8B3", fontSize: 12, fontWeight: "600" },
  toggleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 4 },
  chJumpInput: {
    height: 48,
    width: 150,
    borderRadius: 8,
    backgroundColor: "#121214",
    paddingHorizontal: 10,
    color: "#ECECEE",
    fontSize: 12,
  },
  chRow: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  chRowTitle: { color: "#ECECEE", fontSize: 13, flex: 1 },
  endFooter: { padding: 32, paddingBottom: 148, alignItems: "center", gap: 10 },
  endLabel: { color: "#ECECEE", fontSize: 21, fontWeight: "700" },
  endNextSub: { color: "#A8A8B3", fontSize: 13 },
  endNextBtn: {
    marginTop: 6,
    paddingHorizontal: 24,
    minHeight: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  endBtnText: { fontSize: 14, fontWeight: "700" },
  endBackBtn: { paddingVertical: 10 },
});