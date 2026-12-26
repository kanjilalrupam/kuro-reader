import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Pause, Play, Search, Trash2, X, Clock3, Ellipsis, ArrowUpRight, BookOpen, CheckCircle2 } from "lucide-react-native";
import { Artwork, feed, FeedSheet, FeedTabs } from "../components/ActivityFeed";
import { TopBarAvatar } from "../components/TopBarAvatar";
import {
  applyCachedAniList,
  enrichWithAniList,
  fetchAniListUserMangaList,
  hydrateAniListCache,
  type AniListListEntry,
} from "../sources/anilist";
import { browseUnified } from "../sources/unified";
import { useAniListAuth, useHistory, useHistoryPaused } from "../storage/store";
import { useTheme } from "../theme";
import type { Chapter, HistoryEntry, MangaItem } from "../types";

interface Props {
  onOpenReader: (manga: MangaItem, chapter: Chapter) => void;
  onOpenManga?: (manga: MangaItem) => void;
  onOpenAccount: () => void;
  scrollToTopTick?: number;
}

type MergedHistoryItem =
  | { kind: "local"; entry: HistoryEntry; updatedAt: number; aniList?: AniListListEntry }
  | { kind: "anilist"; aniList: AniListListEntry; updatedAt: number };

function normTitle(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() || t.trim();
}

export function HistoryScreen({
  onOpenReader,
  onOpenManga,
  onOpenAccount,
  scrollToTopTick,
}: Props) {
  const { items, recordProgress, removeHistoryItem } = useHistory();
  const { paused, togglePaused } = useHistoryPaused();
  const { aniListSession } = useAniListAuth();
  const { colors } = useTheme();

  const [filter, setFilter] = useState<"All" | "In progress" | "Finished" | "AniList">("All");
  const [menu, setMenu] = useState<HistoryEntry | null>(null);
  const [opening, setOpening] = useState<number | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [undoItem, setUndoItem] = useState<HistoryEntry | null>(null);
  const [enrichedLocal, setEnrichedLocal] = useState(() =>
    items.map((h) => {
      if (h.sourceId === "anilist") return h;
      const m = applyCachedAniList([
        { title: h.mangaTitle, coverUrl: h.coverUrl, coverHeaders: h.coverHeaders },
      ])[0];
      return { ...h, mangaTitle: m.title, coverUrl: m.coverUrl, coverHeaders: m.coverHeaders };
    })
  );
  const [aniListItems, setAniListItems] = useState<AniListListEntry[]>([]);
  const scrollRef = useRef<React.ElementRef<typeof ScrollView> | null>(null);

  useEffect(() => {
    if (scrollToTopTick) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [scrollToTopTick]);

  useEffect(() => {
    let active = true;
    void hydrateAniListCache().then(() => {
      if (!active) return;
      setEnrichedLocal(
        items.map((h) => {
          if (h.sourceId === "anilist") return h;
          const m = applyCachedAniList([
            { title: h.mangaTitle, coverUrl: h.coverUrl, coverHeaders: h.coverHeaders },
          ])[0];
          return { ...h, mangaTitle: m.title, coverUrl: m.coverUrl, coverHeaders: m.coverHeaders };
        })
      );
      const need = items.filter((h) => h.sourceId !== "anilist");
      if (need.length === 0) return;
      void enrichWithAniList(
        need.map((h) => ({ title: h.mangaTitle, coverUrl: h.coverUrl, coverHeaders: h.coverHeaders })),
        48
      ).then((res) => {
        if (!active) return;
        const mapByTitle = new Map(res.map((r, idx) => [need[idx].id, r]));
        setEnrichedLocal(
          items.map((h) => {
            const r = mapByTitle.get(h.id);
            if (!r) return h;
            return {
              ...h,
              mangaTitle: r.title || h.mangaTitle,
              coverUrl: r.coverUrl || h.coverUrl,
              coverHeaders: r.coverUrl ? undefined : h.coverHeaders,
            };
          })
        );
      });
    });
    return () => {
      active = false;
    };
  }, [items]);

  useEffect(() => {
    if (!aniListSession?.token) {
      setAniListItems([]);
      return;
    }
    let active = true;
    void fetchAniListUserMangaList(aniListSession.token).then((list) => {
      if (active) {
        setAniListItems(list);
      }
    });
    return () => {
      active = false;
    };
  }, [aniListSession?.token]);

  const { sections, featured } = useMemo(() => {
    const aniByTitle = new Map<string, AniListListEntry>();
    for (const a of aniListItems) aniByTitle.set(normTitle(a.title), a);

    const usedSeries = new Set<string>();
    const all: MergedHistoryItem[] = [];

    for (const entry of enrichedLocal) {
      const nt = normTitle(entry.mangaTitle);
      if (usedSeries.has(nt)) continue; // One row per series
      usedSeries.add(nt);
      const match = aniByTitle.get(nt);
      all.push({
        kind: "local",
        entry,
        updatedAt: entry.updatedAt,
        aniList: match,
      });
    }

    for (const a of aniListItems) {
      const nt = normTitle(a.title);
      if (usedSeries.has(nt)) continue;
      usedSeries.add(nt);
      all.push({ kind: "anilist", aniList: a, updatedAt: a.updatedAt });
    }

    const matching = query.trim()
      ? all.filter((m) => {
          const t = m.kind === "local" ? m.entry.mangaTitle : m.aniList.title;
          return t.toLowerCase().includes(query.trim().toLowerCase());
        })
      : all;

    const filtered = matching.filter(item => {
      if (filter === "All") return true;
      if (filter === "AniList") return Boolean(item.aniList);
      if (item.kind === "anilist") return false;
      const complete = item.entry.totalPages > 0 && item.entry.page >= item.entry.totalPages;
      return filter === "Finished" ? complete : !complete;
    });
    filtered.sort((a, b) => b.updatedAt - a.updatedAt);
    const latest = !searchOpen && filter === "All" && filtered.find(item =>
      item.kind === "local" && item.entry.page < item.entry.totalPages);
    const featured = latest && latest.kind === "local" ? latest.entry : null;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfYesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();

    const groups: Array<{ label: string; items: MergedHistoryItem[] }> = [
      { label: "Today", items: [] },
      { label: "Yesterday", items: [] },
      { label: "Earlier", items: [] },
    ];

    for (const item of filtered) {
      if (item === latest) continue;
      if (item.updatedAt >= startOfToday) groups[0].items.push(item);
      else if (item.updatedAt >= startOfYesterday) groups[1].items.push(item);
      else groups[2].items.push(item);
    }

    return { sections: groups.filter(g => g.items.length), featured };
  }, [enrichedLocal, aniListItems, filter, query, searchOpen]);

  async function handleOpenAniList(a: AniListListEntry) {
    if (!onOpenManga || opening !== null) return;
    setOpening(a.mediaId);
    try {
      const res = await browseUnified({ mode: "search", format: "all", query: a.title, page: 1 });
      const match = res.items.find(it => normTitle(it.title) === normTitle(a.title)) ?? res.items[0];
      if (match) onOpenManga({ ...match, title: a.title, coverUrl: a.coverUrl || match.coverUrl });
      else Alert.alert("Series unavailable", "No source found for " + a.title);
    } catch {
      Alert.alert("Couldn’t open series", "Please try again.");
    } finally {
      setOpening(null);
    }
  }

  function series(e: HistoryEntry): MangaItem {
    return { id: e.mangaId, sourceId: e.sourceId, title: e.mangaTitle, coverUrl: e.coverUrl, coverHeaders: e.coverHeaders };
  }

  function resume(e: HistoryEntry) {
    onOpenReader(series(e), {
      id: e.chapterId, mangaId: e.mangaId, sourceId: e.sourceId,
      title: e.chapterTitle, chapterNumber: null, lang: "en",
    });
  }

  useEffect(() => {
    if (!undoItem) return;
    const timeout = setTimeout(() => setUndoItem(null), 5000);
    return () => clearTimeout(timeout);
  }, [undoItem]);

  const progress = (e: HistoryEntry) => Math.min(100, Math.round(e.page * 100 / Math.max(1, e.totalPages)));
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView ref={scrollRef} contentContainerStyle={{ paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={feed.header}>
          <Text style={[feed.title, { color: colors.text }]}>History</Text>
          <Pressable onPress={() => void togglePaused()} style={feed.icon}
            accessibilityLabel={paused ? "Resume history recording" : "Pause history"}>
            {paused ? <Play size={19} color={colors.accent} /> : <Pause size={19} color={colors.textSecondary} />}
          </Pressable>
          <Pressable style={feed.icon} accessibilityLabel="Search history"
            onPress={() => { setSearchOpen(!searchOpen); setQuery(""); }}>
            {searchOpen ? <X size={22} color={colors.text} /> : <Search size={21} color={colors.text} />}
          </Pressable>
          <TopBarAvatar onPress={onOpenAccount} />
        </View>
        {paused && (
          <Pressable onPress={() => void togglePaused()} style={[styles.notice, { backgroundColor: colors.accentSoft }]}>
            <Text style={{ color: colors.accent, fontWeight: "600" }}>History paused · Tap to resume recording</Text>
          </Pressable>
        )}
        {searchOpen && (
          <TextInput value={query} onChangeText={setQuery} autoFocus placeholder="Search your history"
            placeholderTextColor={colors.textMuted} style={[styles.notice, { color: colors.text, backgroundColor: colors.surfaceAlt }]} />
        )}
        <FeedTabs labels={["All", "In progress", "Finished", "AniList"] as const} value={filter} onSelect={setFilter} />
        <View style={{ paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}>
          {featured && (
            <View style={styles.hero}>
              <Artwork horizontal uri={featured.coverUrl} headers={featured.coverHeaders} />
              <Pressable style={styles.heroBody} onPress={() => resume(featured)} onLongPress={() => setMenu(featured)}
                accessibilityRole="button" accessibilityLabel={"Resume " + featured.mangaTitle + " at page " + featured.page}>
                <View style={styles.inline}>
                  <Clock3 size={14} color="#D0BEFF" />
                  <Text style={styles.kicker}>CONTINUE READING</Text>
                </View>
                <Text numberOfLines={3} style={styles.heroTitle}>{featured.mangaTitle}</Text>
                <Text numberOfLines={1} style={styles.heroMeta}>{featured.chapterTitle}</Text>
                <Text style={styles.heroMeta}>Page {featured.page} of {featured.totalPages}</Text>
                <View style={styles.inline}>
                  <View style={[styles.track, { backgroundColor: "#ffffff38" }]}>
                    <View style={[styles.fill, { width: `${progress(featured)}%`, backgroundColor: "#C8B4FF" }]} />
                  </View>
                  <Text style={{ fontSize: 12, color: "#EEE8FA", fontWeight: "600" }}>{progress(featured)}%</Text>
                </View>
                <View style={styles.resume}>
                  <Play size={15} color="#241940" fill="#241940" />
                  <Text style={{ color: "#241940", fontWeight: "800", fontSize: 15 }}>Resume</Text>
                </View>
              </Pressable>
              <Pressable style={styles.heroMenu} hitSlop={7} onPress={() => setMenu(featured)} accessibilityLabel="More reading options">
                <Ellipsis size={21} color="white" />
              </Pressable>
            </View>
          )}
          {!featured && !sections.length && (
            <View style={feed.empty}>
              <Clock3 size={36} color={colors.accent} />
              <Text style={[feed.label, { color: colors.text }]}>{query || filter !== "All" ? "No matching series" : "No reading history yet"}</Text>
              <Text style={{ color: colors.textSecondary, textAlign: "center" }}>
                {filter === "AniList" && !aniListSession ? "Connect AniList from your account." : "Your recent reads appear here."}
              </Text>
            </View>
          )}
          {sections.map(section => (
            <View key={section.label}>
              <View style={feed.section}>
                <Text style={[feed.label, { color: colors.text }]}>{section.label}</Text>
                <Text style={[feed.count, { backgroundColor: colors.surfaceAlt, color: colors.textSecondary }]}>{section.items.length}</Text>
              </View>
              {section.items.map(item => {
                const local = item.kind === "local" ? item.entry : null;
                const title = item.kind === "local" ? item.entry.mangaTitle : item.aniList.title;
                const done = local && local.totalPages > 0 && local.page >= local.totalPages;
                const date = new Date(item.updatedAt);
                const time = section.label === "Earlier"
                  ? date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
                  : date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
                const cover = local?.coverUrl || item.aniList?.coverUrl;
                return (
                  <View key={local?.id ?? "ani-" + item.aniList!.mediaId} style={[styles.row, { borderColor: colors.border }]}>
                    <Pressable style={styles.rowMain}
                      accessibilityRole="button" accessibilityLabel={(local ? "Resume " : "View series ") + title}
                      onLongPress={local ? () => setMenu(local) : undefined}
                      onPress={() => local ? resume(local) : void handleOpenAniList(item.aniList!)}>
                      <View style={[styles.cover, { backgroundColor: colors.surfaceAlt }]}>
                        {cover ? <Image source={{ uri: cover, headers: local?.coverHeaders }} style={StyleSheet.absoluteFill} />
                          : <BookOpen size={20} color={colors.textMuted} />}
                      </View>
                      <View style={styles.body}>
                        <Text numberOfLines={2} style={[styles.name, { color: colors.text }]}>{title}</Text>
                        <Text numberOfLines={1} style={[styles.meta, { color: colors.textSecondary }]}>
                          {local ? local.chapterTitle : "AniList  ·  Ch. " + item.aniList!.progress}
                        </Text>
                        <View style={[styles.inline, { flexWrap: "wrap" }]}>
                          {done && <CheckCircle2 size={13} color={colors.accent} />}
                          {local && <Text style={[styles.small, { color: colors.accent }]}>{done ? "Finished" : "Page " + local.page + " of " + local.totalPages}</Text>}
                          <Text style={[styles.small, { color: colors.textMuted }]}>{local ? "·  " : ""}{time}</Text>
                        </View>
                      </View>
                      {!local && (opening === item.aniList!.mediaId
                        ? <ActivityIndicator color={colors.accent} />
                        : <ArrowUpRight size={20} color={colors.textMuted} />)}
                    </Pressable>
                    {local && (
                      <Pressable onPress={() => setMenu(local)} accessibilityLabel={"Options for " + title} style={feed.icon}>
                        <Ellipsis color={colors.textSecondary} size={21} />
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
      {menu && (
        <FeedSheet title={menu.mangaTitle} onClose={() => setMenu(null)}>
          <Pressable style={styles.option} onPress={() => { setMenu(null); resume(menu); }}>
            <Play size={19} color={colors.accent} /><Text style={{ color: colors.text }}>Resume at page {menu.page}</Text>
          </Pressable>
          {onOpenManga && (
            <Pressable style={styles.option} onPress={() => { setMenu(null); onOpenManga(series(menu)); }}>
              <BookOpen size={19} color={colors.accent} /><Text style={{ color: colors.text }}>View series</Text>
            </Pressable>
          )}
          <Pressable style={styles.option} onPress={() => { void removeHistoryItem(menu.id); setUndoItem(menu); setMenu(null); }}>
            <Trash2 size={19} color="#E65D68" /><Text style={{ color: colors.text }}>Remove from history</Text>
          </Pressable>
        </FeedSheet>
      )}
      {undoItem && (
        <View style={[styles.snack, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text numberOfLines={1} style={{ flex: 1, color: colors.text }}>Removed {undoItem.mangaTitle}</Text>
          <TouchableOpacity hitSlop={10} onPress={() => { void recordProgress(undoItem); setUndoItem(null); }}>
            <Text style={{ color: colors.accent, fontWeight: "700" }}>Undo</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { marginHorizontal: 16, paddingHorizontal: 16, paddingVertical: 13, borderRadius: 14, marginTop: 8 },
  hero: { marginTop: 18, borderRadius: 22, overflow: "hidden", backgroundColor: "#12111E", borderWidth: 1, borderColor: "#39354C" },
  heroBody: { padding: 18, paddingRight: "39%", gap: 5 },
  heroMenu: { position: "absolute", top: 12, right: 12, width: 35, height: 35, borderRadius: 20, backgroundColor: "#100F1ECB", alignItems: "center", justifyContent: "center" },
  inline: { flexDirection: "row", alignItems: "center", gap: 6 },
  kicker: { color: "#D0BEFF", fontWeight: "800", fontSize: 10, letterSpacing: 1, flexShrink: 1 },
  heroTitle: { fontSize: 20, lineHeight: 24, fontWeight: "800", letterSpacing: -0.5, color: "white", marginTop: 5 },
  heroMeta: { fontSize: 13, color: "#E3DFEF" },
  track: { flex: 1, height: 4, borderRadius: 6, overflow: "hidden" },
  fill: { height: 4, borderRadius: 6 },
  resume: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#CBBBFF", alignSelf: "flex-start", marginTop: 7, borderRadius: 24, paddingHorizontal: 22, minHeight: 48 },
  row: { flexDirection: "row", alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, paddingRight: 6, minHeight: 100 },
  cover: { width: 56, height: 80, borderRadius: 10, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  body: { flex: 1, gap: 5 },
  name: { fontSize: 15, lineHeight: 20, fontWeight: "700" },
  meta: { fontSize: 13 },
  small: { fontSize: 12, fontWeight: "500" },
  option: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 56 },
  snack: { position: "absolute", bottom: 10, left: 16, right: 16, padding: 16, borderRadius: 16, borderWidth: 1, flexDirection: "row", gap: 12 },
});
