import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Dimensions,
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
import { WebView } from "react-native-webview";
import { getChapterPages, getChapterWebUrl, getMangaDetails, isCloudflareSource, parseSourcePagesHtml } from "../sources/unified";
import {
  mangaKey,
  useDownloads,
  useHistory,
  useHistoryPaused,
  useLibrary,
  useReaderSettings,
} from "../storage/store";
import { useTheme } from "../theme";
import type { Chapter, FitMode, MangaItem, PageItem, ReadingMode } from "../types";

interface Props {
  manga: MangaItem;
  chapter: Chapter;
  initialChapters?: Chapter[];
  onBack: () => void;
  onChangeChapter: (chapter: Chapter) => void;
}

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");
const TAP_HINT_KEY = "kuro.mobile.tapHintShown.v1";

function WebtoonPage({
  item,
  fitMode,
}: {
  item: PageItem;
  fitMode: FitMode;
}) {
  const [ratio, setRatio] = useState(1.42);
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
}

export function ReaderScreen({
  manga,
  chapter,
  initialChapters,
  onBack,
  onChangeChapter,
}: Props) {
  const { colors } = useTheme();
  const { settings, updateSettings } = useReaderSettings();
  const { items: historyItems, recordProgress } = useHistory();
  const { paused: historyPaused } = useHistoryPaused();
  const { markChapterRead } = useLibrary();
  const { downloads } = useDownloads();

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
  const [bgWebViewUrl, setBgWebViewUrl] = useState<string | null>(null);
  const webViewRef = useRef<WebView<{}> | null>(null);
  const bgWebViewRef = useRef<WebView<{}> | null>(null);
  const bgTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hudVisible, setHudVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const [chapterSearch, setChapterSearch] = useState("");
  const [dimmer, setDimmer] = useState<0 | 0.25 | 0.45>(0);
  const [resumeToast, setResumeToast] = useState<string | null>(null);
  const [tapHintVisible, setTapHintVisible] = useState(false);

  const flatListRef = useRef<FlatList<PageItem> | null>(null);
  const scrubberWidthRef = useRef(SCREEN_W - 88);
  const latestPageRef = useRef(0);
  const pagesLenRef = useRef(0);
  const historyRef = useRef(historyItems);
  historyRef.current = historyItems;
  latestPageRef.current = currentPage;
  pagesLenRef.current = pages.length;

  const flushProgress = useCallback(() => {
    const total = pagesLenRef.current;
    if (total === 0 || historyPaused) return;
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
    });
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

  const jumpToPage = useCallback(
    (index: number, animated = false) => {
      if (pagesLenRef.current === 0) return;
      const clamped = Math.max(0, Math.min(pagesLenRef.current - 1, index));
      setCurrentPage(clamped);
      latestPageRef.current = clamped;
      if (activeMode === "webtoon" && flatListRef.current) {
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
      setPages(pageList);
      pagesLenRef.current = pageList.length;
      const saved = historyRef.current.find(
        (h) => h.chapterId === chapter.id && h.mangaId === manga.id
      );
      if (saved && saved.page > 1 && pageList.length > 1) {
        const resumeIdx =
          saved.page < pageList.length ? saved.page : pageList.length - 1;
        setCurrentPage(resumeIdx);
        latestPageRef.current = resumeIdx;
        setResumeToast(`Resumed at page ${resumeIdx + 1}`);
        setTimeout(() => {
          if (flatListRef.current) {
            try {
              flatListRef.current.scrollToIndex({
                index: resumeIdx,
                animated: false,
                viewPosition: 0,
              });
            } catch {
              // fallback handled
            }
          }
        }, 120);
      }
    },
    [chapter.id, manga.id]
  );

  useEffect(() => {
    let active = true;
    if (bgTimeoutRef.current) {
      clearTimeout(bgTimeoutRef.current);
      bgTimeoutRef.current = null;
    }
    setBgWebViewUrl(null);
    setLoading(true);
    setError(null);
    setCurrentPage(0);
    setResumeToast(null);

    const dlKey = `${chSrc}:${manga.id}:${chapter.id}`;
    const offline = downloads[dlKey];
    let handedOffToBg = false;

    Promise.all([
      initialChapters && initialChapters.length > 0
        ? Promise.resolve(initialChapters)
        : getMangaDetails(manga.sourceId, manga.id).then((d) => d.chapters).catch(() => []),
      offline ? Promise.resolve(offline.pages) : getChapterPages(chSrc, chapter.id),
    ])
      .then(([chList, pageList]) => {
        if (!active) return;
        setChapters(chList);
        applyLoadedPages(pageList);
      })
      .catch((e) => {
        if (!active) return;
        const msg = e instanceof Error ? e.message : "Failed to load pages";
        if (isCloudflareSource(chSrc) && chapterWebUrl && msg.includes("verification")) {
          handedOffToBg = true;
          setBgWebViewUrl(chapterWebUrl);
          bgTimeoutRef.current = setTimeout(() => {
            if (!active) return;
            setBgWebViewUrl(null);
            setLoading(false);
            setError(msg);
          }, 6500);
        } else {
          setError(msg);
        }
      })
      .finally(() => {
        if (active && !handedOffToBg) setLoading(false);
      });

    return () => {
      active = false;
      if (bgTimeoutRef.current) {
        clearTimeout(bgTimeoutRef.current);
        bgTimeoutRef.current = null;
      }
    };
  }, [manga.sourceId, manga.id, chapter.id, chSrc, chapterWebUrl, initialChapters, downloads, applyLoadedPages]);

  useEffect(() => {
    if (!resumeToast) return;
    const t = setTimeout(() => setResumeToast(null), 2400);
    return () => clearTimeout(t);
  }, [resumeToast]);  const ordered = useMemo(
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
    ? Boolean(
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

  const scrubberResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const w = Math.max(1, scrubberWidthRef.current);
          const ratio = Math.max(0, Math.min(1, evt.nativeEvent.locationX / w));
          const target = Math.round(ratio * Math.max(0, pagesLenRef.current - 1));
          jumpToPage(target, false);
        },
        onPanResponderMove: (evt) => {
          const w = Math.max(1, scrubberWidthRef.current);
          const ratio = Math.max(0, Math.min(1, evt.nativeEvent.locationX / w));
          const target = Math.round(ratio * Math.max(0, pagesLenRef.current - 1));
          jumpToPage(target, false);
        },
      }),
    [jumpToPage]
  );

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
        else if (nextCh) {
          flushProgress();
          onChangeChapter(nextCh);
        }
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
        else if (nextCh) {
          flushProgress();
          onChangeChapter(nextCh);
        }
      }
    } else {
      setHudVisible((v) => !v);
    }
  }

  const progressPct =
    pages.length > 0 ? Math.round(((currentPage + 1) / pages.length) * 100) : 0;
  const readerBg = settings.oledBlack ? "#000000" : "#121214";

  return (
    <View style={[styles.container, { backgroundColor: readerBg }]}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={styles.loadingText}>Loading pages...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <TouchableOpacity onPress={onBack} style={styles.errorBackBtn}>
              <Text style={styles.errorBackText}>Go Back</Text>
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
      ) : activeMode === "webtoon" ? (
        <FlatList
          ref={flatListRef}
          data={pages}
          initialNumToRender={4}
          maxToRenderPerBatch={4}
          windowSize={5}
          removeClippedSubviews
          keyExtractor={(item) => String(item.index)}
          onScrollToIndexFailed={(info) => {
            setTimeout(() => {
              flatListRef.current?.scrollToOffset({
                offset: info.averageItemLength * info.index,
                animated: false,
              });
            }, 150);
          }}
          onViewableItemsChanged={({ viewableItems }) => {
            const first = viewableItems[0];
            if (first && typeof first.index === "number") {
              setCurrentPage(first.index);
            }
          }}
          viewabilityConfig={{ itemVisiblePercentThreshold: 35 }}
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={1}
              onPress={() => {
                if (settingsOpen) setSettingsOpen(false);
                else setHudVisible((v) => !v);
              }}
            >
              <WebtoonPage item={item} fitMode={fitMode} />
            </TouchableOpacity>
          )}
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
                  Back to series
                </Text>
              </TouchableOpacity>
            </View>
          }
        />
      ) : (
        <TouchableOpacity
          activeOpacity={1}
          onPress={(e) => handlePageTap(e.nativeEvent.locationX)}
          style={styles.singleWrap}
        >
          {pages[currentPage] && (
            <Image
              source={{
                uri: pages[currentPage].url,
                headers: pages[currentPage].headers,
              }}
              style={styles.singleImg}
              resizeMode="contain"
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

      {hudVisible && (
        <View style={styles.topHud}>
          <TouchableOpacity
            onPress={() => {
              flushProgress();
              onBack();
            }}
            style={styles.hudIconBtn}
          >
            <ArrowLeft size={19} color="#ECECEE" />
          </TouchableOpacity>

          <Text numberOfLines={1} style={styles.hudTitle}>
            {manga.title}, {chapter.title}
          </Text>

          <TouchableOpacity
            onPress={() => setSettingsOpen(true)}
            style={styles.hudIconBtn}
          >
            <Settings size={18} color="#ECECEE" />
          </TouchableOpacity>
        </View>
      )}

      {hudVisible && (
        <View style={styles.bottomHud}>
          <View style={styles.scrubberRow}>
            <Text style={styles.pageNum}>{currentPage + 1}</Text>
            <View
              style={styles.scrubberHitArea}
              onLayout={(e) => {
                scrubberWidthRef.current = e.nativeEvent.layout.width;
              }}
              {...scrubberResponder.panHandlers}
            >
              <View style={styles.scrubberTrack}>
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
                      left: `${Math.max(0, Math.min(95, progressPct - 2))}%`,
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
              onPress={() => setChaptersOpen(true)}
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
        </View>
      )}

      {bgWebViewUrl && (
        <View style={{ width: 0, height: 0, opacity: 0, position: "absolute" }} pointerEvents="none">
          <WebView
            ref={bgWebViewRef}
            source={{ uri: bgWebViewUrl }}
            javaScriptEnabled
            domStorageEnabled
            onLoadEnd={() => {
              bgWebViewRef.current?.injectJavaScript(`
                (function() {
                  var tries = 0;
                  function check() {
                    tries++;
                    var isCf = (document.title || "").indexOf("Just a moment") !== -1;
                    var imgs = document.querySelectorAll("img").length;
                    if (!isCf && imgs > 0) {
                      window.ReactNativeWebView.postMessage(JSON.stringify({
                        type: "cf_pages",
                        html: document.documentElement.outerHTML
                      }));
                      return;
                    }
                    if (tries < 14) setTimeout(check, 450);
                  }
                  check();
                })();
                true;
              `);
            }}
            onMessage={(event: { nativeEvent: { data: string } }) => {
              try {
                const msg = JSON.parse(event.nativeEvent.data);
                if (msg?.type === "cf_pages" && typeof msg.html === "string") {
                  const parsed = parseSourcePagesHtml(chSrc, msg.html);
                  if (parsed.length > 0) {
                    if (bgTimeoutRef.current) {
                      clearTimeout(bgTimeoutRef.current);
                      bgTimeoutRef.current = null;
                    }
                    setBgWebViewUrl(null);
                    setError(null);
                    setLoading(false);
                    applyLoadedPages(parsed);
                  }
                }
              } catch {}
            }}
          />
        </View>
      )}
      <Modal visible={webViewOpen} animationType="slide" onRequestClose={() => setWebViewOpen(false)}>
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Text style={{ color: colors.text, fontWeight: "700", flex: 1 }}>
              Verify &amp; Close when loaded
            </Text>
            <TouchableOpacity onPress={() => setWebViewOpen(false)}>
              <X size={20} color={colors.text} />
            </TouchableOpacity>
          </View>
          {chapterWebUrl && (
            <WebView
              ref={webViewRef}
              source={{ uri: chapterWebUrl }}
              style={{ flex: 1 }}
              javaScriptEnabled
              domStorageEnabled
              onLoadEnd={() => {
                webViewRef.current?.injectJavaScript(`
                  (function() {
                    var tries = 0;
                    function check() {
                      tries++;
                      var isCf = (document.title || "").indexOf("Just a moment") !== -1;
                      var imgs = document.querySelectorAll("img").length;
                      if (!isCf && imgs > 0) {
                        window.ReactNativeWebView.postMessage(JSON.stringify({
                          type: "cf_pages",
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
                  if (msg?.type === "cf_pages" && typeof msg.html === "string") {
                    const parsed = parseSourcePagesHtml(chSrc, msg.html);
                    if (parsed.length > 0) {
                      setWebViewOpen(false);
                      setError(null);
                      setLoading(false);
                      applyLoadedPages(parsed);
                    }
                  }
                } catch {}
              }}
            />
          )}
        </View>
      </Modal>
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
          <TouchableOpacity activeOpacity={1} style={styles.settingsSheet}>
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
                  ["single-rtl", "Right-left"],
                  ["single-ltr", "L-right"],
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

            <Text style={styles.settingsLabel}>Brightness / Dimmer</Text>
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
                  value={t.value}
                  onValueChange={t.onChange}
                  trackColor={{ true: colors.accent, false: "#2C2C33" }}
                />
              </View>
            ))}
          </TouchableOpacity>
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
              data={filteredChapters}
              keyExtractor={(c) => c.id}
              style={{ maxHeight: SCREEN_H * 0.5 }}
              renderItem={({ item }) => {
                const isCur = item.id === chapter.id;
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
                      isCur && { backgroundColor: "rgba(255,138,101,0.14)" },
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
  singleImg: { width: SCREEN_W, height: SCREEN_H },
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
    backgroundColor: "rgba(18,18,20,0.9)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  hudIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  hudTitle: { flex: 1, color: "#ECECEE", fontSize: 13, fontWeight: "700" },
  resumeToast: {
    position: "absolute",
    top: 74,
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
    bottom: 14,
    left: 24,
    right: 24,
    borderRadius: 18,
    backgroundColor: "rgba(18,18,20,0.92)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  scrubberRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  pageNum: { color: "#A8A8B3", fontSize: 12, fontWeight: "600", minWidth: 26, textAlign: "center" },
  scrubberHitArea: { flex: 1, height: 24, justifyContent: "center" },
  scrubberTrack: {
    height: 4,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 999,
    justifyContent: "center",
  },
  scrubberFill: { height: 4, borderRadius: 999 },
  scrubberThumb: {
    position: "absolute",
    width: 14,
    height: 14,
    borderRadius: 7,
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
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  chListBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 10,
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
  settingsTitle: { color: "#ECECEE", fontSize: 16, fontWeight: "700" },
  settingsLabel: { color: "#A8A8B3", fontSize: 12, fontWeight: "600" },
  modeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  modeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#26262C",
    borderWidth: 1,
    borderColor: "#2C2C33",
  },
  modeChipText: { color: "#A8A8B3", fontSize: 12, fontWeight: "600" },
  toggleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 4 },
  chJumpInput: {
    height: 36,
    width: 150,
    borderRadius: 8,
    backgroundColor: "#121214",
    paddingHorizontal: 10,
    color: "#ECECEE",
    fontSize: 12,
  },
  chRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  chRowTitle: { color: "#ECECEE", fontSize: 13, flex: 1 },
  endFooter: { padding: 32, alignItems: "center", gap: 10 },
  endLabel: { color: "#ECECEE", fontSize: 16, fontWeight: "700" },
  endNextSub: { color: "#A8A8B3", fontSize: 13 },
  endNextBtn: {
    marginTop: 6,
    paddingHorizontal: 24,
    height: 46,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  endBtnText: { fontSize: 14, fontWeight: "700" },
  endBackBtn: { paddingVertical: 10 },
});