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
  Settings,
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
  useEffect(() => {
    Image.getSize(
      item.url,
      (w, h) => {
        if (w > 0 && h > 0) setRatio(h / w);
      },
      () => {}
    );
  }, [item.url]);

  return (
    <Image
      source={{ uri: item.url, headers: item.headers }}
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
  const nextCh = chIdx >= 0 && chIdx < ordered.length - 1 ? ordered[chIdx + 1] : null;

  useEffect(() => {
    if (pages.length === 0) return;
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
    void markChapterRead(
      manga.sourceId,
      manga.id,
      chapter.id,
      true,
      chapter.title
    );
  }, [
    pages.length,
    currentPage,
    manga,
    chapter.id,
    chapter.title,
    recordProgress,
    markChapterRead,
  ]);

  function handlePageTap(x: number) {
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
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={1}
              onPress={() => setHudVisible((v) => !v)}
            >
              <WebtoonPage item={item} />
            </TouchableOpacity>
          )}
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
          <Text style={styles.settingsTitle}>Reading Mode</Text>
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
                onPress={() => {
                  void updateSettings({ readingMode: k });
                  setSettingsOpen(false);
                }}
                style={[
                  styles.modeChip,
                  settings.readingMode === k && styles.modeChipActive,
                ]}
              >
                <Text style={styles.modeChipText}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {hudVisible && (
        <View style={styles.bottomHud}>
          <TouchableOpacity
            disabled={!prevCh}
            onPress={() => prevCh && onChangeChapter(prevCh)}
            style={[styles.chNavBtn, !prevCh && styles.disabled]}
          >
            <ChevronLeft size={18} color="#ffffff" />
            <Text style={styles.chNavText}>Prev</Text>
          </TouchableOpacity>

          <Text style={styles.pageText}>
            {pages.length > 0 ? `${currentPage + 1} / ${pages.length}` : "0 / 0"}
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
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000000" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 24 },
  loadingText: { color: "#a1a1aa", fontSize: 13 },
  errorText: { color: "#fca5a5", fontSize: 13, textAlign: "center" },
  singleWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  singleImg: { width: SCREEN_W, height: SCREEN_H },
  topHud: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 56,
    backgroundColor: "rgba(9,9,11,0.9)",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 10,
  },
  hudBtn: { padding: 8, borderRadius: 10, backgroundColor: "#18181b" },
  hudTitleWrap: { flex: 1 },
  hudTitle: { color: "#ffffff", fontSize: 14, fontWeight: "700" },
  hudSub: { color: "#a1a1aa", fontSize: 11 },
  settingsBox: {
    position: "absolute",
    top: 64,
    right: 12,
    backgroundColor: "#18181b",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#27272a",
    padding: 14,
    gap: 10,
  },
  settingsTitle: { color: "#ffffff", fontSize: 13, fontWeight: "700" },
  modeRow: { flexDirection: "row", gap: 6 },
  modeChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: "#09090b",
    borderWidth: 1,
    borderColor: "#27272a",
  },
  modeChipActive: { backgroundColor: "#4f46e5", borderColor: "#6366f1" },
  modeChipText: { color: "#ffffff", fontSize: 11, fontWeight: "600" },
  bottomHud: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
    backgroundColor: "rgba(9,9,11,0.9)",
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