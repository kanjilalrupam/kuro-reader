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
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  List,
  Moon,
  Settings,
  Sparkles,
  X,
} from "lucide-react-native";
import { fetchAniListInfo, parseChapterProgress, updateAniListProgress } from "../sources/anilist";
import { getChapterPages, getMangaDetails } from "../sources/unified";
import { useAniListAuth, useHistory, useLibrary, useReaderSettings } from "../storage/store";
import type { Chapter, MangaItem, PageItem, ReadingMode } from "../types";

interface Props {
  manga: MangaItem;
  chapter: Chapter;
  initialChapters?: Chapter[];
  onBack: () => void;
  onChangeChapter: (chapter: Chapter) => void;
}

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");

function WebtoonPage({ item }: { item: PageItem }) {
  const [ratio, setRatio] = useState(1.42);

  return (
    <Image
      source={{ uri: item.url, headers: item.headers }}
      onLoad={(e) => {
        const src = e.nativeEvent?.source;
        if (src && src.width > 0 && src.height > 0) {
          setRatio(src.height / src.width);
        }
      }}
      style={{ width: SCREEN_W, height: SCREEN_W * ratio }}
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
  const { settings, updateSettings } = useReaderSettings();
  const { items: historyItems, recordProgress } = useHistory();
  const { markChapterRead } = useLibrary();
  const { aniListSession } = useAniListAuth();

  const [chapters, setChapters] = useState<Chapter[]>(initialChapters ?? []);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [currentPage, setCurrentPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hudVisible, setHudVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const [dimmer, setDimmer] = useState<0 | 0.25 | 0.45>(0);
  const [resumeToast, setResumeToast] = useState<string | null>(null);

  const flatListRef = useRef<FlatList<PageItem> | null>(null);
  const scrubberWidthRef = useRef(SCREEN_W - 64);
  const latestPageRef = useRef(0);
  const pagesLenRef = useRef(0);
  const historyRef = useRef(historyItems);
  historyRef.current = historyItems;
  latestPageRef.current = currentPage;
  pagesLenRef.current = pages.length;

  const flushProgress = useCallback(() => {
    const total = pagesLenRef.current;
    if (total === 0) return;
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
      if (settings.readingMode === "webtoon" && flatListRef.current) {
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
    [settings.readingMode]
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setCurrentPage(0);
    setResumeToast(null);

    Promise.all([
      initialChapters && initialChapters.length > 0
        ? Promise.resolve(initialChapters)
        : getMangaDetails(manga.sourceId, manga.id).then((d) => d.chapters),
      getChapterPages(chapter.sourceId || manga.sourceId, chapter.id),
    ])
      .then(([chList, pageList]) => {
        if (!active) return;
        setChapters(chList);
        setPages(pageList);
        pagesLenRef.current = pageList.length;

        // Restore saved progress (e.g. 40% -> resume at 41%)
        const saved = historyRef.current.find(
          (h) => h.chapterId === chapter.id && h.mangaId === manga.id
        );
        if (saved && saved.page > 1 && pageList.length > 1) {
          const resumeIdx =
            saved.page < pageList.length ? saved.page : pageList.length - 1;
          setCurrentPage(resumeIdx);
          latestPageRef.current = resumeIdx;
          const pct = Math.round(((resumeIdx + 1) / pageList.length) * 100);
          setResumeToast(`Resumed at ${pct}% • Page ${resumeIdx + 1}/${pageList.length}`);
          setTimeout(() => {
            if (active && flatListRef.current) {
              try {
                flatListRef.current.scrollToIndex({
                  index: resumeIdx,
                  animated: false,
                  viewPosition: 0,
                });
              } catch {
                // fallback handled by onScrollToIndexFailed
              }
            }
          }, 120);
        }
      })
      .catch((e) => {
        if (active) {
          setError(e instanceof Error ? e.message : "Failed to load pages");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [manga.sourceId, manga.id, chapter.id, initialChapters]);

  useEffect(() => {
    if (!resumeToast) return;
    const t = setTimeout(() => setResumeToast(null), 2800);
    return () => clearTimeout(t);
  }, [resumeToast]);

  const ordered = useMemo(
    () =>
      [...chapters].sort(
        (a, b) => (a.chapterNumber ?? 0) - (b.chapterNumber ?? 0)
      ),
    [chapters]
  );

  const chIdx = ordered.findIndex((c) => c.id === chapter.id);
  const prevCh = chIdx > 0 ? ordered[chIdx - 1] : null;
  const nextCh =
    chIdx >= 0 && chIdx < ordered.length - 1 ? ordered[chIdx + 1] : null;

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
    if (pages.length === 0 || !aniListSession?.token) return;
    const chNum = parseChapterProgress(chapter.chapterNumber, chapter.title);
    if (!chNum) return;
    void fetchAniListInfo(manga.title).then((info) => {
      if (info?.id) {
        void updateAniListProgress({
          token: aniListSession.token,
          mediaId: info.id,
          progress: chNum,
          status: "CURRENT",
        });
      }
    });
  }, [pages.length, manga.title, chapter.chapterNumber, chapter.title, aniListSession?.token]);

  // Debounced progress save while reading
  useEffect(() => {
    if (pages.length === 0) return;
    const timer = setTimeout(flushProgress, 500);
    return () => clearTimeout(timer);
  }, [pages.length, currentPage, flushProgress]);

  // Flush immediately when app goes to background or component unmounts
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
    if (settingsOpen) {
      setSettingsOpen(false);
      return;
    }
    if (settings.readingMode === "webtoon") {
      setHudVisible((v) => !v);
      return;
    }
    const isRtl = settings.readingMode === "single-rtl";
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

  return (
    <View style={styles.container}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#818cf8" />
          <Text style={styles.loadingText}>Loading pages...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={onBack} style={styles.errorBackBtn}>
            <Text style={styles.errorBackText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      ) : settings.readingMode === "webtoon" ? (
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
              <WebtoonPage item={item} />
            </TouchableOpacity>
          )}
          ListFooterComponent={
            <View style={styles.endFooter}>
              <Text style={styles.endBadge}>CHAPTER COMPLETE</Text>
              <Text style={styles.endLabel}>{chapter.title}</Text>
              <View style={styles.endActions}>
                {prevCh && (
                  <TouchableOpacity
                    onPress={() => {
                      flushProgress();
                      onChangeChapter(prevCh);
                    }}
                    style={styles.endPrevBtn}
                  >
                    <ChevronLeft size={16} color="#e4e4e7" />
                    <Text style={styles.endBtnText}>Previous</Text>
                  </TouchableOpacity>
                )}
                {nextCh && (
                  <TouchableOpacity
                    onPress={() => {
                      flushProgress();
                      onChangeChapter(nextCh);
                    }}
                    style={styles.endNextBtn}
                  >
                    <Text style={styles.endBtnText}>Next Chapter</Text>
                    <ChevronRight size={16} color="#ffffff" />
                  </TouchableOpacity>
                )}
              </View>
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

      {/* Night Dimmer Overlay */}
      {dimmer > 0 && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: `rgba(0,0,0,${dimmer})` },
          ]}
        />
      )}

      {/* Auto-Resume Toast */}
      {resumeToast && (
        <View pointerEvents="none" style={styles.resumeToast}>
          <Sparkles size={13} color="#a5b4fc" />
          <Text style={styles.resumeToastText}>{resumeToast}</Text>
        </View>
      )}

      {/* Floating Compact Progress Pill when HUD is hidden */}
      {!hudVisible && settings.showPageNumber && pages.length > 0 && (
        <View pointerEvents="none" style={styles.floatingPill}>
          <Text style={styles.floatingPillPct}>{progressPct}%</Text>
          <Text style={styles.floatingPillText}>
            {currentPage + 1} / {pages.length}
          </Text>
        </View>
      )}

      {/* Modern Floating Top Bar */}
      {hudVisible && (
        <View style={styles.topHud}>
          <TouchableOpacity
            onPress={() => {
              flushProgress();
              onBack();
            }}
            style={styles.hudIconBtn}
          >
            <ArrowLeft size={19} color="#ffffff" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setChaptersOpen(true)}
            style={styles.hudCenterPill}
          >
            <Text numberOfLines={1} style={styles.hudTitle}>
              {manga.title}
            </Text>
            <View style={styles.hudSubRow}>
              <Text numberOfLines={1} style={styles.hudSub}>
                {chapter.title}
              </Text>
              <ChevronDown size={13} color="#a5b4fc" />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setSettingsOpen(true)}
            style={styles.hudIconBtn}
          >
            <Settings size={18} color="#ffffff" />
          </TouchableOpacity>
        </View>
      )}

      {/* Modern Floating Bottom Dock with Interactive Scrubber */}
      {hudVisible && (
        <View style={styles.bottomHud}>
          <View style={styles.progressHeader}>
            <View style={styles.pctBadge}>
              <Text style={styles.pctBadgeText}>{progressPct}%</Text>
            </View>
            <Text style={styles.pageText}>
              {pages.length > 0
                ? `Page ${currentPage + 1} of ${pages.length}`
                : "0 / 0"}
            </Text>
            <Text style={styles.modeMiniTag}>
              {settings.readingMode === "webtoon"
                ? "Webtoon"
                : settings.readingMode === "single-rtl"
                ? "RTL"
                : "LTR"}
            </Text>
          </View>

          <View
            style={styles.scrubberHitArea}
            onLayout={(e) => {
              scrubberWidthRef.current = e.nativeEvent.layout.width;
            }}
            {...scrubberResponder.panHandlers}
          >
            <View style={styles.scrubberTrack}>
              <View
                style={[styles.scrubberFill, { width: `${progressPct}%` }]}
              />
              <View
                style={[
                  styles.scrubberThumb,
                  { left: `${Math.max(0, Math.min(96, progressPct - 2))}%` },
                ]}
              />
            </View>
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
              <ChevronLeft size={17} color="#ffffff" />
              <Text style={styles.chNavText}>Prev</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setChaptersOpen(true)}
              style={styles.chListBtn}
            >
              <List size={15} color="#c7d2fe" />
              <Text style={styles.chListText}>Chapters</Text>
            </TouchableOpacity>

            <TouchableOpacity
              disabled={!nextCh}
              onPress={() => {
                if (nextCh) {
                  flushProgress();
                  onChangeChapter(nextCh);
                }
              }}
              style={[styles.chNavBtnPrimary, !nextCh && styles.disabled]}
            >
              <Text style={styles.chNavText}>Next</Text>
              <ChevronRight size={17} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Bottom Sheet: Reader Settings */}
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
          <TouchableOpacity
            activeOpacity={1}
            style={styles.settingsSheet}
          >
            <View style={styles.sheetHandle} />
            <View style={styles.settingsHeader}>
              <Text style={styles.settingsTitle}>Reader Settings</Text>
              <TouchableOpacity onPress={() => setSettingsOpen(false)}>
                <X size={18} color="#a1a1aa" />
              </TouchableOpacity>
            </View>

            <Text style={styles.settingsLabel}>Reading Mode</Text>
            <View style={styles.modeRow}>
              {(
                [
                  ["webtoon", "Webtoon"],
                  ["single-rtl", "Manga (RTL)"],
                  ["single-ltr", "Single (LTR)"],
                ] as Array<[ReadingMode, string]>
              ).map(([k, label]) => (
                <TouchableOpacity
                  key={k}
                  onPress={() => void updateSettings({ readingMode: k })}
                  style={[
                    styles.modeChip,
                    settings.readingMode === k && styles.modeChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.modeChipText,
                      settings.readingMode === k && styles.modeChipTextActive,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.settingsLabel}>Night Dimmer</Text>
            <View style={styles.modeRow}>
              {(
                [
                  [0, "Off"],
                  [0.25, "25%"],
                  [0.45, "45%"],
                ] as Array<[0 | 0.25 | 0.45, string]>
              ).map(([val, label]) => (
                <TouchableOpacity
                  key={label}
                  onPress={() => setDimmer(val)}
                  style={[
                    styles.modeChip,
                    dimmer === val && styles.modeChipActive,
                  ]}
                >
                  <Moon size={12} color="#e4e4e7" />
                  <Text
                    style={[
                      styles.modeChipText,
                      dimmer === val && styles.modeChipTextActive,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              onPress={() =>
                void updateSettings({ showPageNumber: !settings.showPageNumber })
              }
              style={styles.toggleRow}
            >
              <Text style={styles.settingsLabel}>Show Floating Progress Pill</Text>
              <View
                style={[
                  styles.pillSwitch,
                  settings.showPageNumber && styles.pillSwitchOn,
                ]}
              >
                <Text style={styles.toggleVal}>
                  {settings.showPageNumber ? "ON" : "OFF"}
                </Text>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Bottom Sheet: Quick Chapter Picker */}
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
              <Text style={styles.settingsTitle}>
                Chapters ({ordered.length})
              </Text>
              <TouchableOpacity onPress={() => setChaptersOpen(false)}>
                <X size={18} color="#a1a1aa" />
              </TouchableOpacity>
            </View>
            <FlatList
              data={ordered}
              keyExtractor={(c) => c.id}
              style={{ maxHeight: SCREEN_H * 0.52 }}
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
                    style={[styles.chRow, isCur && styles.chRowActive]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[styles.chRowTitle, isCur && styles.chRowTitleActive]}
                    >
                      {item.title}
                    </Text>
                    {isCur && <Text style={styles.chNowBadge}>Reading</Text>}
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
  container: { flex: 1, backgroundColor: "#000000" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
  },
  loadingText: { color: "#a1a1aa", fontSize: 13 },
  errorText: { color: "#fca5a5", fontSize: 14, textAlign: "center" },
  errorBackBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: "#27272a",
  },
  errorBackText: { color: "#ffffff", fontSize: 13, fontWeight: "600" },
  singleWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
  singleImg: { width: SCREEN_W, height: SCREEN_H },
  topHud: {
    position: "absolute",
    top: 12,
    left: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: "rgba(14,14,18,0.88)",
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
  hudCenterPill: { flex: 1, alignItems: "center", gap: 1 },
  hudTitle: { color: "#ffffff", fontSize: 13, fontWeight: "700" },
  hudSubRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  hudSub: { color: "#a5b4fc", fontSize: 11, fontWeight: "600" },
  resumeToast: {
    position: "absolute",
    top: 78,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(15,15,24,0.92)",
    borderWidth: 1,
    borderColor: "rgba(99,102,241,0.5)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  resumeToastText: { color: "#e0e7ff", fontSize: 11, fontWeight: "700" },
  bottomHud: {
    position: "absolute",
    bottom: 14,
    left: 12,
    right: 12,
    borderRadius: 20,
    backgroundColor: "rgba(14,14,18,0.9)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 10,
  },
  progressHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pctBadge: {
    backgroundColor: "rgba(99,102,241,0.22)",
    borderWidth: 1,
    borderColor: "rgba(99,102,241,0.45)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  pctBadgeText: { color: "#c7d2fe", fontSize: 11, fontWeight: "800" },
  pageText: { color: "#e4e4e7", fontSize: 12, fontWeight: "600" },
  modeMiniTag: {
    color: "#a1a1aa",
    fontSize: 11,
    fontWeight: "600",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  scrubberHitArea: {
    height: 24,
    justifyContent: "center",
  },
  scrubberTrack: {
    height: 5,
    backgroundColor: "rgba(255,255,255,0.14)",
    borderRadius: 999,
    position: "relative",
    justifyContent: "center",
  },
  scrubberFill: {
    height: 5,
    backgroundColor: "#6366f1",
    borderRadius: 999,
  },
  scrubberThumb: {
    position: "absolute",
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#ffffff",
    borderWidth: 2.5,
    borderColor: "#6366f1",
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
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  chNavBtnPrimary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: "#4f46e5",
  },
  chListBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: "rgba(99,102,241,0.14)",
    borderWidth: 1,
    borderColor: "rgba(99,102,241,0.3)",
  },
  chListText: { color: "#e0e7ff", fontSize: 12, fontWeight: "700" },
  chNavText: { color: "#ffffff", fontSize: 13, fontWeight: "700" },
  disabled: { opacity: 0.35 },
  floatingPill: {
    position: "absolute",
    bottom: 18,
    right: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(12,12,16,0.82)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  floatingPillPct: { color: "#818cf8", fontSize: 11, fontWeight: "800" },
  floatingPillText: { color: "#e4e4e7", fontSize: 11, fontWeight: "600" },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-end",
  },
  settingsSheet: {
    backgroundColor: "#141418",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    padding: 18,
    paddingBottom: 28,
    gap: 12,
  },
  chaptersSheet: {
    backgroundColor: "#141418",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    padding: 18,
    paddingBottom: 26,
    gap: 10,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#3f3f46",
    alignSelf: "center",
    marginBottom: 4,
  },
  settingsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  settingsTitle: { color: "#ffffff", fontSize: 16, fontWeight: "700" },
  settingsLabel: { color: "#a1a1aa", fontSize: 12, fontWeight: "600" },
  modeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  modeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#202026",
    borderWidth: 1,
    borderColor: "#2e2e38",
  },
  modeChipActive: { backgroundColor: "#4f46e5", borderColor: "#6366f1" },
  modeChipText: { color: "#a1a1aa", fontSize: 12, fontWeight: "600" },
  modeChipTextActive: { color: "#ffffff" },
  toggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 6,
  },
  pillSwitch: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#27272a",
  },
  pillSwitchOn: { backgroundColor: "#4f46e5" },
  toggleVal: { color: "#ffffff", fontSize: 11, fontWeight: "700" },
  chRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 4,
  },
  chRowActive: {
    backgroundColor: "rgba(99,102,241,0.16)",
    borderWidth: 1,
    borderColor: "rgba(99,102,241,0.35)",
  },
  chRowTitle: { color: "#d4d4d8", fontSize: 13, fontWeight: "500", flex: 1 },
  chRowTitleActive: { color: "#ffffff", fontWeight: "700" },
  chNowBadge: {
    color: "#818cf8",
    fontSize: 11,
    fontWeight: "700",
    marginLeft: 8,
  },
  endFooter: {
    padding: 28,
    alignItems: "center",
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: "#18181b",
    backgroundColor: "#09090b",
  },
  endBadge: {
    color: "#818cf8",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  endLabel: { color: "#ffffff", fontSize: 15, fontWeight: "700" },
  endActions: { flexDirection: "row", gap: 10 },
  endPrevBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#27272a",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  endNextBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#4f46e5",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  endBtnText: { color: "#ffffff", fontSize: 13, fontWeight: "600" },
});