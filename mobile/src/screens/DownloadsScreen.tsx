import React, { useMemo, useState } from "react";
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { ArrowLeft, Check, Download, Trash2 } from "lucide-react-native";
import { useDownloads } from "../storage/store";
import { useTheme } from "../theme";

interface Props {
  onBack: () => void;
  onOpenSeries: (sourceId: string, mangaId: string, title: string, coverUrl: string) => void;
}

export function DownloadsScreen({ onBack, onOpenSeries }: Props) {
  const { colors } = useTheme();
  const {
    list,
    queue,
    wifiOnly,
    deleteAfterRead,
    savePrefs,
    removeDownloadedSeries,
  } = useDownloads();

  const [managing, setManaging] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const grouped = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        sourceId: string;
        mangaId: string;
        mangaTitle: string;
        coverUrl: string;
        count: number;
        sizeBytes: number;
      }
    >();
    for (const ch of list) {
      const k = `${ch.sourceId}:${ch.mangaId}`;
      const prev = map.get(k);
      if (prev) {
        prev.count += 1;
        prev.sizeBytes += ch.sizeBytes || 0;
      } else {
        map.set(k, {
          key: k,
          sourceId: ch.sourceId,
          mangaId: ch.mangaId,
          mangaTitle: ch.mangaTitle,
          coverUrl: ch.coverUrl,
          count: 1,
          sizeBytes: ch.sizeBytes || 0,
        });
      }
    }
    return Array.from(map.values());
  }, [list]);

  const totalMb = (
    list.reduce((acc, item) => acc + (item.sizeBytes || 0), 0) /
    (1024 * 1024)
  ).toFixed(1);

  const selectedBytes = grouped
    .filter((g) => selected.has(g.key))
    .reduce((acc, g) => acc + g.sizeBytes, 0);

  function toggleSelect(k: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }

  function confirmDeleteSelected() {
    if (selected.size === 0) return;
    const mb = (selectedBytes / (1024 * 1024)).toFixed(1);
    Alert.alert(
      "Remove downloads",
      `Free ${mb} MB by deleting ${selected.size} downloaded series?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            for (const g of grouped) {
              if (selected.has(g.key)) {
                await removeDownloadedSeries(g.sourceId, g.mangaId);
              }
            }
            setSelected(new Set());
            setManaging(false);
          },
        },
      ]
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={onBack} style={styles.iconBtn}>
          <ArrowLeft size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>Downloads</Text>
        {grouped.length > 0 && (
          <TouchableOpacity
            onPress={() => {
              setManaging((v) => !v);
              setSelected(new Set());
            }}
          >
            <Text style={[styles.manageLink, { color: colors.accent }]}>
              {managing ? "Done" : "Manage"}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={[styles.storageSub, { color: colors.textSecondary }]}>
          {totalMb} MB used on this device
        </Text>

        {queue.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Queue
            </Text>
            {queue.map((q) => (
              <View
                key={q.key}
                style={[
                  styles.row,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={[styles.rowTitle, { color: colors.text }]}>
                    {q.mangaTitle}, {q.chapterTitle}
                  </Text>
                  <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                    {q.status === "failed" ? "Failed" : `${q.progress}%`}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            On this phone
          </Text>
          {grouped.length === 0 ? (
            <View
              style={[
                styles.emptyBox,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Download size={26} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                No downloads yet. Save chapters from any series to read offline.
              </Text>
            </View>
          ) : (
            grouped.map((g) => {
              const isSel = selected.has(g.key);
              const mb = (g.sizeBytes / (1024 * 1024)).toFixed(1);
              return (
                <TouchableOpacity
                  key={g.key}
                  onPress={() => {
                    if (managing) toggleSelect(g.key);
                    else onOpenSeries(g.sourceId, g.mangaId, g.mangaTitle, g.coverUrl);
                  }}
                  style={[
                    styles.row,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  {managing && (
                    <View
                      style={[
                        styles.checkBox,
                        {
                          borderColor: isSel ? colors.accent : colors.border,
                          backgroundColor: isSel ? colors.accent : "transparent",
                        },
                      ]}
                    >
                      {isSel && <Check size={12} color={colors.textOnAccent} />}
                    </View>
                  )}
                  {g.coverUrl ? (
                    <Image source={{ uri: g.coverUrl }} style={styles.thumb} />
                  ) : null}
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={[styles.rowTitle, { color: colors.text }]}>
                      {g.mangaTitle}
                    </Text>
                    <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                      {g.count} ch., {mb} MB
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </View>

        {managing && selected.size > 0 && (
          <TouchableOpacity
            onPress={confirmDeleteSelected}
            style={[styles.deleteBar, { backgroundColor: colors.accent }]}
          >
            <Trash2 size={16} color={colors.textOnAccent} />
            <Text style={[styles.deleteBarText, { color: colors.textOnAccent }]}>
              Delete selected ({(selectedBytes / (1024 * 1024)).toFixed(1)} MB)
            </Text>
          </TouchableOpacity>
        )}

        <View
          style={[
            styles.prefsCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.prefRow}>
            <Text style={[styles.prefLabel, { color: colors.text }]}>
              Download on Wi-Fi only
            </Text>
            <Switch
              value={wifiOnly}
              onValueChange={(v) => void savePrefs({ wifiOnly: v })}
              trackColor={{ true: colors.accent, false: colors.surfaceAlt }}
            />
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.prefRow}>
            <Text style={[styles.prefLabel, { color: colors.text }]}>
              Delete after reading
            </Text>
            <Switch
              value={deleteAfterRead}
              onValueChange={(v) => void savePrefs({ deleteAfterRead: v })}
              trackColor={{ true: colors.accent, false: colors.surfaceAlt }}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    gap: 12,
  },
  iconBtn: { width: 40, height: 40, justifyContent: "center" },
  title: { flex: 1, fontSize: 20, fontWeight: "700" },
  manageLink: { fontSize: 14, fontWeight: "600" },
  scroll: { padding: 16, gap: 16, paddingBottom: 32 },
  storageSub: { fontSize: 13 },
  section: { gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: "700" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  thumb: { width: 42, height: 63, borderRadius: 6 },
  rowTitle: { fontSize: 14, fontWeight: "600" },
  rowSub: { fontSize: 12, marginTop: 2 },
  emptyBox: {
    padding: 24,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    gap: 8,
  },
  emptyText: { fontSize: 13, textAlign: "center", lineHeight: 19 },
  deleteBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
  },
  deleteBarText: { fontSize: 14, fontWeight: "700" },
  prefsCard: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  prefRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
  },
  prefLabel: { fontSize: 14, fontWeight: "500" },
  divider: { height: 1 },
});