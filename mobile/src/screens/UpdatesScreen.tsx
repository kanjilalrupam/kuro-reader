import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  useWindowDimensions,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ChevronDown, Download, Check, RefreshCw, Layers, BookOpen, CircleCheck } from "lucide-react-native";
import { Artwork, feed, FeedSheet, FeedTabs } from "../components/ActivityFeed";
import { TopBarAvatar } from "../components/TopBarAvatar";
import { applyCachedAniList } from "../sources/anilist";
import { getChapterPages, getMangaDetails } from "../sources/unified";
import { downloadPagesToDisk, hasLocalPages } from "../storage/downloader";
import { useDownloads, useLibrary } from "../storage/store";
import { useTheme } from "../theme";
import type { Chapter, MangaItem } from "../types";

interface GroupedUpdate {
  manga: MangaItem;
  chapters: Chapter[];
  latestAt: number;
}

function downloadKey(manga: MangaItem, ch: Chapter) {
  return [ch.sourceId || manga.sourceId, manga.id, ch.id].join(":");
}

function groupKey(manga: MangaItem) {
  return manga.sourceId + ":" + manga.id;
}

function chapterLabel(ch: Chapter) {
  if (ch.chapterNumber == null) return ch.title;
  return (ch.sourceId === "webtoons" ? "Episode " : "Ch. ") + ch.chapterNumber;
}

interface Props {
  onOpenReader: (manga: MangaItem, chapter: Chapter) => void;
  onOpenAccount: () => void;
  scrollToTopTick?: number;
}

export function UpdatesScreen({
  onOpenReader,
  onOpenAccount,
  scrollToTopTick,
}: Props) {
  const { list, entries, loaded } = useLibrary();
  const { downloads, saveDownloadedChapter } = useDownloads();
  const { colors } = useTheme();

  const [groups, setGroups] = useState<GroupedUpdate[]>([]);
  const [failed, setFailed] = useState(0);
  const [checked, setChecked] = useState(0);
  const [loading, setLoading] = useState(false);
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const [filter, setFilter] = useState<"All chapters" | "Unread" | "Downloaded">("All chapters");
  const [selected, setSelected] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const columns = Math.max(2, Math.floor((width - 20) / 170));
  const cardWidth = Math.floor((width - 32 - (columns - 1) * 12) / columns);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const listRef = useRef(list);
  listRef.current = list;
  const scrollRef = useRef<React.ElementRef<typeof ScrollView> | null>(null);

  useEffect(() => {
    if (scrollToTopTick) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [scrollToTopTick]);

  const checking = useRef(false);
  const refresh = useCallback(async (force = false) => {
    if (checking.current) return;
    const current = listRef.current;
    if (current.length === 0) {
      setGroups([]);
      return;
    }
    checking.current = true;
    setFailed(0);
    setChecked(0);
    setLoading(true);
    try {
      const queue = applyCachedAniList(current.slice(0, 12).map(e => e.manga));
      const results: GroupedUpdate[] = [];
      // Leave connections free for chapter images and foreground searches.
      async function worker() {
        while (queue.length && checking.current) {
          const m = queue.shift()!;
          try {
            const d = await getMangaDetails(m.sourceId, m.id, undefined, { refresh: force });
            const chs = d.chapters.slice(0, 5);
            const latestAt = chs[0]?.publishedAt
              ? new Date(chs[0].publishedAt).getTime()
              : 0;
            if (chs.length) {
              results.push({ manga: m, chapters: chs, latestAt });
              setGroups([...results].sort((a, b) => b.latestAt - a.latestAt));
            }
          } catch {
            setFailed(count => count + 1);
          } finally {
            setChecked(count => count + 1);
          }
        }
      }
      await Promise.all([worker(), worker(), worker()]);
      if (!results.length) setGroups([]);
      setCheckedAt(Date.now());
    } catch {
      Alert.alert("Couldn’t check updates", "Pull down to try again.");
    } finally {
      checking.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => () => { checking.current = false; }, []);

  useEffect(() => {
    if (loaded && listRef.current.length > 0) {
      void refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  const sections = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    const startOfYesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();

    const buckets: Array<{ label: string; items: GroupedUpdate[] }> = [
      { label: "Today", items: [] },
      { label: "Yesterday", items: [] },
      { label: "Earlier", items: [] },
      { label: "Undated", items: [] },
    ];

    for (const g of groups) {
      const readSet = new Set(
        entries[`${g.manga.sourceId}:${g.manga.id}`]?.readChapterIds ?? []
      );
      const chs = g.chapters.filter(ch => {
        if (filter === "Unread") return !readSet.has(ch.id);
        if (filter === "Downloaded") return hasLocalPages(downloads[downloadKey(g.manga, ch)]);
        return true;
      });
      if (chs.length === 0) continue;
      const item = { ...g, chapters: chs, latestAt: Date.parse(chs[0].publishedAt ?? "") || 0 };
      if (!item.latestAt) buckets[3].items.push(item);
      else if (item.latestAt >= startOfToday) buckets[0].items.push(item);
      else if (item.latestAt >= startOfYesterday) buckets[1].items.push(item);
      else buckets[2].items.push(item);
    }
    for (const bucket of buckets) bucket.items.sort((a, b) => b.latestAt - a.latestAt);
    return buckets.filter((b) => b.items.length > 0);
  }, [groups, entries, filter, downloads]);

  async function handleDownload(manga: MangaItem, ch: Chapter) {
    const key = downloadKey(manga, ch);
    if (hasLocalPages(downloads[key])) return;
    setDownloadingKey(key);
    try {
      const remotePages = await getChapterPages(ch.sourceId || manga.sourceId, ch.id);
      const { pages, sizeBytes } = await downloadPagesToDisk(key, remotePages);
      await saveDownloadedChapter({
        key,
        sourceId: ch.sourceId || manga.sourceId,
        mangaId: manga.id,
        mangaTitle: manga.title,
        coverUrl: manga.coverUrl,
        chapterId: ch.id,
        chapterTitle: ch.title,
        pages,
        sizeBytes,
        downloadedAt: Date.now(),
      });
      if (!hasLocalPages({ pages })) Alert.alert("Download incomplete", "Some pages still require internet. Tap download to retry.");
    } catch {
      Alert.alert("Download failed", "Try again from the series page.");
    } finally {
      setDownloadingKey(null);
    }
  }

  const active = sections.flatMap(section => section.items).find(group => groupKey(group.manga) === selected);
  const hasRead = (manga: MangaItem, ch: Chapter) =>
    entries[groupKey(manga)]?.readChapterIds.includes(ch.id) ?? false;

  function downloadButton(manga: MangaItem, ch: Chapter, onCover = false) {
    const key = downloadKey(manga, ch);
    const saved = hasLocalPages(downloads[key]);
    const busy = downloadingKey === key;
    const color = onCover ? "#FFFFFF" : colors.accent;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={(saved ? "Downloaded " : "Download ") + manga.title + ", " + ch.title}
        disabled={!!downloadingKey || saved} onPress={() => void handleDownload(manga, ch)}
        style={[feed.icon, onCover && styles.download]}>
        <View style={[styles.disk, { backgroundColor: onCover ? "#100F1ED9" : colors.accentSoft }]}>
          {busy ? <ActivityIndicator size="small" color={color} /> :
            saved ? <Check size={19} color={color} /> : <Download size={17} color={color} />}
        </View>
      </Pressable>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading && checkedAt !== null}
          onRefresh={() => void refresh(true)} tintColor={colors.accent} colors={[colors.accent]} />}
        contentContainerStyle={{ paddingBottom: 36 }}>
        <View style={feed.header}>
          <Text style={[feed.title, { color: colors.text }]}>Updates</Text>
          <Pressable style={feed.icon} accessibilityLabel="Refresh updates" disabled={loading}
            onPress={() => void refresh(true)}>
            {loading ? <ActivityIndicator color={colors.accent} /> : <RefreshCw size={20} color={colors.text} />}
          </Pressable>
          <TopBarAvatar onPress={onOpenAccount} />
        </View>
        <FeedTabs labels={["All chapters", "Unread", "Downloaded"] as const} value={filter} onSelect={setFilter} />
        <View style={{ paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}>
          {failed > 0 && !loading && (
            <Pressable onPress={() => void refresh(true)} style={[styles.alert, { backgroundColor: colors.surface }]}>
              <Text style={{ flex: 1, color: colors.textSecondary }}>Couldn’t check {failed} series</Text>
              <Text style={{ color: colors.accent, fontWeight: "700" }}>Retry</Text>
            </Pressable>
          )}
          {!sections.length && (loading || !loaded ? (
            <View style={{ marginTop: 26, gap: 16 }}>
              <Text style={{ color: colors.textSecondary }}>Checking {checked} of {Math.min(list.length, 12)} series…</Text>
              <View style={styles.grid}>
                {[0, 1, 2, 3].map(key => <View key={key} style={{ width: cardWidth, aspectRatio: 0.8, backgroundColor: colors.surface, borderRadius: 17 }} />)}
              </View>
            </View>
          ) : (
            <View style={feed.empty}>
              {filter === "Downloaded" ? <Download size={32} color={colors.accent} /> : <CircleCheck size={32} color={colors.accent} />}
              <Text style={[feed.label, { color: colors.text, textAlign: "center" }]}>
                {!list.length ? "Your library is empty" : filter === "Downloaded" ? "No recent downloads" :
                  failed ? "No results to show" : filter === "Unread" ? "You’re caught up" : "No recent chapters"}
              </Text>
              <Text style={{ color: colors.textSecondary, textAlign: "center" }}>
                {!list.length ? "Add a series to see its latest chapters." : filter === "Downloaded" ?
                  "Look in Downloads for older saved chapters." : "Pull down to check for updates."}
              </Text>
            </View>
          ))}
          {sections.map((section, index) => (
            <View key={section.label}>
              <View style={feed.section}>
                <Text style={[feed.label, { color: colors.text }]}>{section.label}</Text>
                <Text style={[feed.count, { color: colors.textSecondary, backgroundColor: colors.surfaceAlt }]}>{section.items.length}</Text>
                {index === 0 && (
                  <Text numberOfLines={1} style={[styles.checked, { color: colors.textMuted }]}>
                    {loading ? "Checking " + checked + " of " + Math.min(list.length, 12) :
                      checkedAt ? "Checked " + new Date(checkedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : ""}
                  </Text>
                )}
              </View>
              <View style={styles.grid}>
                {section.items.map(({ manga, chapters }) => {
                  const chapter = chapters[0];
                  const key = groupKey(manga);
                  const read = hasRead(manga, chapter);
                  return (
                    <View key={key} style={[styles.card, { width: cardWidth, backgroundColor: colors.surface }]}>
                      <View style={styles.poster}>
                        <Pressable style={styles.openChapter} accessibilityRole="button"
                          accessibilityLabel={manga.title + ", " + chapter.title + (read ? ", read" : ", unread")}
                          onPress={() => onOpenReader(manga, chapter)}>
                          <Artwork uri={manga.coverUrl} headers={manga.coverHeaders} />
                          <View style={styles.badge}>
                            {!read && <View style={styles.dot} />}
                            <Text numberOfLines={1} style={styles.chapterLabel}>{chapterLabel(chapter)}</Text>
                          </View>
                          <Text numberOfLines={3} style={styles.posterTitle}>{manga.title}</Text>
                        </Pressable>
                        {downloadButton(manga, chapter, true)}
                      </View>
                      <Pressable onPress={() => setSelected(key)} style={styles.listButton}
                        accessibilityRole="button" accessibilityLabel={"Show recent chapters of " + manga.title}>
                        <Layers size={16} color={colors.accent} />
                        <Text numberOfLines={1} style={[styles.countLabel, { color: colors.textSecondary }]}>
                          {chapters.length} {chapters.length === 1 ? "chapter" : "chapters"}
                        </Text>
                        <ChevronDown size={17} color={colors.textMuted} />
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
      {active && (
        <FeedSheet title={active.manga.title} onClose={() => setSelected(null)}>
          {active.chapters.map(ch => {
            const read = hasRead(active.manga, ch);
            const stamp = ch.publishedAt ? Date.parse(ch.publishedAt) : NaN;
            return (
              <View key={ch.id} style={[styles.chapterRow, { borderTopColor: colors.border }]}>
                <Pressable style={styles.readButton} onPress={() => { setSelected(null); onOpenReader(active.manga, ch); }}>
                  <BookOpen size={18} color={read ? colors.textMuted : colors.accent} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text numberOfLines={2} style={{ color: colors.text, fontSize: 15, fontWeight: "600" }}>{ch.title}</Text>
                    <Text style={{ color: read ? colors.textMuted : colors.accent, fontSize: 12 }}>
                      {read ? "Read" : "Unread"}{Number.isFinite(stamp) ? "  ·  " + new Date(stamp).toLocaleDateString() : ""}
                    </Text>
                  </View>
                </Pressable>
                {downloadButton(active.manga, ch)}
              </View>
            );
          })}
        </FeedSheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  alert: { marginTop: 14, flexDirection: "row", alignItems: "center", paddingHorizontal: 14, minHeight: 48, borderRadius: 14 },
  checked: { flex: 1, textAlign: "right", fontSize: 12, fontWeight: "500" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  card: { borderRadius: 17, overflow: "hidden" },
  poster: { width: "100%", aspectRatio: 0.81 },
  openChapter: { flex: 1, justifyContent: "flex-end", padding: 12, gap: 6 },
  download: { position: "absolute", top: 2, right: 2 },
  disk: { alignItems: "center", justifyContent: "center", width: 34, height: 34, borderRadius: 18 },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
  dot: { width: 7, height: 7, backgroundColor: "#C6A5FF", borderRadius: 4 },
  chapterLabel: { color: "#F0E8FF", textShadowRadius: 5, textShadowColor: "#000", textShadowOffset: { width: 0, height: 1 }, flexShrink: 1, fontWeight: "700", fontSize: 12 },
  posterTitle: { color: "#FFFFFF", fontSize: 15, lineHeight: 18, fontWeight: "800", letterSpacing: -0.35 },
  listButton: { flexDirection: "row", gap: 7, alignItems: "center", minHeight: 48, paddingHorizontal: 12 },
  countLabel: { flex: 1, fontSize: 13, fontWeight: "600" },
  chapterRow: { flexDirection: "row", alignItems: "center", borderTopWidth: StyleSheet.hairlineWidth },
  readButton: { flex: 1, flexDirection: "row", alignItems: "center", paddingVertical: 16, gap: 12 },
});
