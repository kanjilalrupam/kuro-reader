import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Moon,
  Settings,
  X,
} from "lucide-react-native";
import { getChapterPages, getMangaDetails } from "../sources/unified";
import { useHistory, useLibrary, useReaderSettings } from "../storage/store";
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
  const { recordProgress } = useHistory();
  const { markChapterRead } = useLibrary();

  const [chapters, setChapters] = useState<Chapter[]>(initialChapters ?? []);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [currentPage, setCurrentPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hudVisible, setHudVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dimmer, setDimmer] = useState<0 | 0.25 | 0.45>(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setCurrentPage(0);

    Promise.all([
      initialChapters && initialChapters.length > 0
        ? Promise.resolve(initialChapters)
        : getMangaDetails(manga.sourceId, manga.id).then((d) => d.chapters),
      getChapterPages(manga.sourceId, chapter.id),
    ])
      .then(([chList, pageList]) => {
        if (!active) return;
        setChapters(chList);
        setPages(pageList);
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
    if (pages.length === 0) return;
    const timer = setTimeout(() => {
      void recordProgress({
        sourceId: manga.sourceId,
        mangaId: manga.id,
        mangaTitle: manga.title,
        coverUrl: manga.coverUrl,
        coverHeaders: manga.coverHeaders,
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        page: currentPage + 1,
        totalPages: pages.length,
      });
    }, 1500);
    return () => clearTimeout(timer);
  }, [
    pages.length,
    currentPage,
    manga,
    chapter.id,
    chapter.title,
    recordProgress,
  ]);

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
        else if (nextCh) onChangeChapter(nextCh);
      } else {
        if (currentPage > 0) setCurrentPage((p) => p - 1);
        else if (prevCh) onChangeChapter(prevCh);
      }
    } else if (x > SCREEN_W * 0.67) {
      if (isRtl) {
        if (currentPage > 0) setCurrentPage((p) => p - 1);
        else if (prevCh) onChangeChapter(prevCh);
      } else {
        if (currentPage < pages.length - 1) setCurrentPage((p) => p + 1);
        else if (nextCh) onChangeChapter(nextCh);
      }
    } else {
      setHudVisible((v) => !v);
    }
  }

  const progressPct =
    pages.length > 0 ? ((currentPage + 1) / pages.length) * 100 : 0;

  return (
    <View style={styles.container}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#6366f1" />
          <Text style={styles.loadingText}>Loading pages...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : settings.readingMode === "webtoon" ? (
        <FlatList
          data={pages}
          keyExtractor={(item) => String(item.index)}
          onViewableItemsChanged={({ viewableItems }) => {
            const first = viewableItems[0];
            if (first && typeof first.index === "number") {
              setCurrentPage(first.index);
            }
          }}
          viewabilityConfig={{ itemVisiblePercentThreshold: 40 }}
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
              <Text style={styles.endLabel}>End of {chapter.title}</Text>
              <View style={styles.endActions}>
                {prevCh && (
                  <TouchableOpacity
                    onPress={() => onChangeChapter(prevCh)}
                    style={styles.endPrevBtn}
                  >
                    <ChevronLeft size={16} color="#e4e4e7" />
                    <Text style={styles.endBtnText}>Previous</Text>
                  </TouchableOpacity>
                )}
                {nextCh && (
                  <TouchableOpacity
                    onPress={() => onChangeChapter(nextCh)}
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

      {/* Floating Page Pill when HUD is hidden */}
      {!hudVisible && settings.showPageNumber && pages.length > 0 && (
        <View pointerEvents="none" style={styles.floatingPill}>
          <Text style={styles.floatingPillText}>
            {currentPage + 1} / {pages.length}
          </Text>
        </View>
      )}

      {hudVisible && (
        <View style={styles.topHud}>
          <TouchableOpacity onPress={onBack} style={styles.hudBtn}>
            <ArrowLeft size={20} color="#ffffff" />
          </TouchableOpacity>
          <View style={styles.hudTitleWrap}>
            <Text numberOfLines={1} style={styles.hudTitle}>
              {manga.title}
            </Text>
            <Text numberOfLines={1} style={styles.hudSub}>
              {chapter.title}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setSettingsOpen((v) => !v)}
            style={styles.hudBtn}
          >
            <Settings size={19} color="#ffffff" />
          </TouchableOpacity>
        </View>
      )}

      {settingsOpen && (
        <View style={styles.settingsBox}>
          <View style={styles.settingsHeader}>
            <Text style={styles.settingsTitle}>Reader Settings</Text>
            <TouchableOpacity onPress={() => setSettingsOpen(false)}>
              <X size={16} color="#a1a1aa" />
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
                <Text style={styles.modeChipText}>{label}</Text>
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
                <Moon size={11} color="#e4e4e7" />
                <Text style={styles.modeChipText}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            onPress={() =>
              void updateSettings({ showPageNumber: !settings.showPageNumber })
            }
            style={styles.toggleRow}
          >
            <Text style={styles.settingsLabel}>Show Floating Page Pill</Text>
            <Text style={styles.toggleVal}>
              {settings.showPageNumber ? "On" : "Off"}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {hudVisible && (
        <View style={styles.bottomHud}>
          <View style={styles.progressTrack}>
            <View
              style={[styles.progressFill, { width: `${progressPct}%` }]}
            />
          </View>
          <View style={styles.bottomRow}>
            <TouchableOpacity
              disabled={!prevCh}
              onPress={() => prevCh && onChangeChapter(prevCh)}
              style={[styles.chNavBtn, !prevCh && styles.disabled]}
            >
              <ChevronLeft size={18} color="#ffffff" />
              <Text style={styles.chNavText}>Prev</Text>
            </TouchableOpacity>

            <Text style={styles.pageText}>
              {pages.length > 0
                ? `${currentPage + 1} / ${pages.length}`
                : "0 / 0"}
            </Text>

            <TouchableOpacity
              disabled={!nextCh}
              onPress={() => nextCh && onChangeChapter(nextCh)}
              style={[styles.chNavBtnPrimary, !nextCh && styles.disabled]}
            >
              <Text style={styles.chNavText}>Next</Text>
              <ChevronRight size={18} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000000" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 24,
  },
  loadingText: { color: "#a1a1aa", fontSize: 13 },
  errorText: { color: "#fca5a5", fontSize: 13, textAlign: "center" },
  singleWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  singleImg: { width: SCREEN_W, height: SCREEN_H },
  endFooter: {
    paddingVertical: 36,
    paddingHorizontal: 20,
    alignItems: "center",
    gap: 14,
  },
  endLabel: { color: "#a1a1aa", fontSize: 13, fontWeight: "600" },
  endActions: { flexDirection: "row", gap: 12 },
  endPrevBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#27272a",
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
  },
  endNextBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#4f46e5",
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  endBtnText: { color: "#ffffff", fontSize: 13, fontWeight: "700" },
  floatingPill: {
    position: "absolute",
    bottom: 16,
    alignSelf: "center",
    backgroundColor: "rgba(9,9,11,0.8)",
    borderWidth: 1,
    borderColor: "#27272a",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
  },
  floatingPillText: { color: "#e4e4e7", fontSize: 11, fontWeight: "600" },
  topHud: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 56,
    backgroundColor: "rgba(9,9,11,0.92)",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#27272a",
  },
  hudBtn: { padding: 8, borderRadius: 10, backgroundColor: "#18181b" },
  hudTitleWrap: { flex: 1 },
  hudTitle: { color: "#ffffff", fontSize: 14, fontWeight: "700" },
  hudSub: { color: "#a1a1aa", fontSize: 11 },
  settingsBox: {
    position: "absolute",
    top: 64,
    right: 12,
    width: 260,
    backgroundColor: "#18181b",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#27272a",
    padding: 14,
    gap: 10,
  },
  settingsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  settingsTitle: { color: "#ffffff", fontSize: 14, fontWeight: "700" },
  settingsLabel: { color: "#a1a1aa", fontSize: 11, fontWeight: "600" },
  modeRow: { flexDirection: "row", gap: 6 },
  modeChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: "#09090b",
    borderWidth: 1,
    borderColor: "#27272a",
  },
  modeChipActive: { backgroundColor: "#4f46e5", borderColor: "#6366f1" },
  modeChipText: { color: "#ffffff", fontSize: 11, fontWeight: "600" },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
  },
  toggleVal: { color: "#818cf8", fontSize: 12, fontWeight: "700" },
  bottomHud: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(9,9,11,0.92)",
    borderTopWidth: 1,
    borderTopColor: "#27272a",
  },
  progressTrack: {
    height: 3,
    backgroundColor: "#27272a",
    width: "100%",
  },
  progressFill: {
    height: 3,
    backgroundColor: "#6366f1",
  },
  bottomRow: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
  },
  chNavBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#18181b",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  chNavBtnPrimary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#4f46e5",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  chNavText: { color: "#ffffff", fontSize: 12, fontWeight: "600" },
  disabled: { opacity: 0.35 },
  pageText: { color: "#d4d4d8", fontSize: 13, fontWeight: "600" },
});