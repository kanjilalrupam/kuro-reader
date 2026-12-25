import React, { useEffect, useState } from "react";
import { ActivityIndicator, Animated, BackHandler, Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { BookMarked, Clock, Compass, Sparkles, User } from "lucide-react-native";
import { supabase } from "./src/lib/supabase";
import { AccountScreen } from "./src/screens/AccountScreen";
import { BrowseScreen } from "./src/screens/BrowseScreen";
import { HistoryScreen } from "./src/screens/HistoryScreen";
import { LibraryScreen } from "./src/screens/LibraryScreen";
import { MangaDetailScreen } from "./src/screens/MangaDetailScreen";
import { ReaderScreen } from "./src/screens/ReaderScreen";
import { UpdatesScreen } from "./src/screens/UpdatesScreen";
import { hydrateAniListCache } from "./src/sources/anilist";
import { ThemeProvider, useTheme } from "./src/theme";
import type { Chapter, MangaItem } from "./src/types";

type Tab = "library" | "browse" | "updates" | "history" | "account";

function AppInner() {
  const { mode, colors } = useTheme();
  const [tab, setTab] = useState<Tab>("browse");
  const [booting, setBooting] = useState(true);
  const fadeAnim = React.useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let active = true;
    Promise.all([
      hydrateAniListCache(),
      new Promise((r) => setTimeout(r, 650)),
    ]).finally(() => {
      if (!active) return;
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 240,
        useNativeDriver: true,
      }).start(() => {
        if (active) setBooting(false);
      });
    });
    return () => { active = false; };
  }, [fadeAnim]);
  const [selectedManga, setSelectedManga] = useState<MangaItem | null>(null);
  const [readerState, setReaderState] = useState<{
    manga: MangaItem;
    chapter: Chapter;
    chapters?: Chapter[];
  } | null>(null);

  useEffect(() => {
    const handleAuthUrl = async (url: string) => {
      if (!url.includes("auth-callback")) return;
      const hash = url.split("#")[1] ?? "";
      const query = url.split("?")[1]?.split("#")[0] ?? "";
      const params = new URLSearchParams(hash || query);
      const access_token = params.get("access_token");
      const refresh_token = params.get("refresh_token");
      const code = params.get("code");
      if (access_token && refresh_token) {
        await supabase.auth.setSession({ access_token, refresh_token });
      } else if (code) {
        await supabase.auth.exchangeCodeForSession(code);
      }
    };
    void Linking.getInitialURL().then((u) => {
      if (u) void handleAuthUrl(u);
    });
    const linkSub = Linking.addEventListener("url", (e) => {
      void handleAuthUrl(e.url);
    });
    return () => linkSub.remove();
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (readerState) {
        setReaderState(null);
        return true;
      }
      if (selectedManga) {
        setSelectedManga(null);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [readerState, selectedManga]);

  return (
    <>
      <StatusBar style={mode === "dark" ? "light" : "dark"} />
      <SafeAreaView
        style={[styles.root, { backgroundColor: colors.bg }]}
        edges={["top", "bottom"]}
      >
        {readerState ? (
          <ReaderScreen
            manga={readerState.manga}
            chapter={readerState.chapter}
            initialChapters={readerState.chapters}
            onBack={() => setReaderState(null)}
            onChangeChapter={(ch) =>
              setReaderState((prev) =>
                prev ? { ...prev, chapter: ch } : null
              )
            }
          />
        ) : selectedManga ? (
          <MangaDetailScreen
            manga={selectedManga}
            onBack={() => setSelectedManga(null)}
            onOpenReader={(manga, chapter, chapters) =>
              setReaderState({ manga, chapter, chapters })
            }
          />
        ) : (
          <View style={styles.main}>
            <View style={styles.content}>
              {tab === "library" && (
                <LibraryScreen
                  onOpenManga={(m) => setSelectedManga(m)}
                  onGoBrowse={() => setTab("browse")}
                />
              )}
              {tab === "browse" && (
                <BrowseScreen onOpenManga={(m) => setSelectedManga(m)} />
              )}
              {tab === "updates" && (
                <UpdatesScreen
                  onOpenReader={(manga, chapter) =>
                    setReaderState({ manga, chapter })
                  }
                />
              )}
              {tab === "history" && (
                <HistoryScreen
                  onOpenReader={(manga, chapter) =>
                    setReaderState({ manga, chapter })
                  }
                  onOpenManga={(m) => setSelectedManga(m)}
                />
              )}
              {tab === "account" && <AccountScreen />}
            </View>

            <View
              style={[
                styles.tabBar,
                {
                  backgroundColor: colors.bg,
                  borderTopColor: colors.border,
                },
              ]}
            >
              {(
                [
                  ["library", "Library", BookMarked],
                  ["browse", "Browse", Compass],
                  ["updates", "Updates", Sparkles],
                  ["history", "History", Clock],
                  ["account", "Account", User],
                ] as const
              ).map(([key, label, Icon]) => {
                const active = tab === key;
                return (
                  <TouchableOpacity
                    key={key}
                    onPress={() => setTab(key)}
                    style={styles.tabItem}
                  >
                    <Icon
                      size={20}
                      color={active ? colors.accentSoft : colors.textMuted}
                    />
                    <Text
                      style={[
                        styles.tabLabel,
                        { color: active ? colors.accentSoft : colors.textMuted },
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}
      </SafeAreaView>
      {booting && (
        <Animated.View style={[StyleSheet.absoluteFill, styles.splashOverlay, { backgroundColor: colors.bg, opacity: fadeAnim }]}>
          <View style={styles.splashLogo}><Text style={styles.splashK}>K</Text><View style={styles.splashDot} /></View>
          <Text style={[styles.splashTitle, { color: colors.text }]}>KuroReader</Text>
          <Text style={[styles.splashSub, { color: colors.textMuted }]}>Multi-Source Manga &amp; Manhwa</Text>
          <ActivityIndicator size="small" color="#6366f1" style={{ marginTop: 18 }} />
        </Animated.View>
      )}
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppInner />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  main: { flex: 1 },
  content: { flex: 1 },
  tabBar: {
    height: 60,
    flexDirection: "row",
    borderTopWidth: 1,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  tabLabel: { fontSize: 11, fontWeight: "600" },
  splashOverlay: {
    alignItems: "center",
    justifyContent: "center",
    zIndex: 999,
  },
  splashLogo: {
    width: 76,
    height: 76,
    borderRadius: 22,
    backgroundColor: "#312e81",
    borderWidth: 1,
    borderColor: "rgba(165,180,252,0.35)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
    position: "relative",
  },
  splashK: { color: "#ffffff", fontSize: 40, fontWeight: "800" },
  splashDot: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#818cf8",
  },
  splashTitle: { fontSize: 22, fontWeight: "800", letterSpacing: 0.3 },
  splashSub: { fontSize: 12, marginTop: 4 },
});