import { AuthContext, useAuthState } from "./src/storage/store";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { BookMarked, Clock, Compass, Download, Sparkles } from "lucide-react-native";
import { supabase } from "./src/lib/supabase";
import { AccountScreen } from "./src/screens/AccountScreen";
import { BrowseScreen } from "./src/screens/BrowseScreen";
import { DownloadsScreen } from "./src/screens/DownloadsScreen";
import { HistoryScreen } from "./src/screens/HistoryScreen";
import { LibraryScreen } from "./src/screens/LibraryScreen";
import { MangaDetailScreen } from "./src/screens/MangaDetailScreen";
import { ReaderScreen } from "./src/screens/ReaderScreen";
import { UpdatesScreen } from "./src/screens/UpdatesScreen";
import { getAniListOAuthUrl, hydrateAniListCache } from "./src/sources/anilist";
import { ThemeProvider, useTheme } from "./src/theme";
import type { Chapter, MangaItem } from "./src/types";

type Tab = "library" | "updates" | "downloads" | "history" | "browse";
const ONBOARD_KEY = "kuro.mobile.onboarded.v3";

function AppInner() {
  const { mode, colors } = useTheme();
  const [tab, setTab] = useState<Tab>("library");
  const [scrollTick, setScrollTick] = useState<Record<Tab, number>>({
    library: 0,
    updates: 0,
    downloads: 0,
    history: 0,
    browse: 0,
  });

  const [selectedManga, setSelectedManga] = useState<MangaItem | null>(null);
  const [readerState, setReaderState] = useState<{
    manga: MangaItem;
    chapter: Chapter;
    chapters?: Chapter[];
  } | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);

  const [onboardStep, setOnboardStep] = useState<number | null>(null);
  const [booting, setBooting] = useState(true);
  const fadeAnim = React.useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let active = true;
    Promise.all([
      hydrateAniListCache(),
      AsyncStorage.getItem(ONBOARD_KEY).then((v) => {
        if (active && !v) setOnboardStep(1);
      }),
    ]).finally(() => {
      if (!active) return;
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }).start(() => {
        if (active) setBooting(false);
      });
    });
    return () => {
      active = false;
    };
  }, [fadeAnim]);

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
      if (accountOpen) {
        setAccountOpen(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [readerState, selectedManga, accountOpen]);

  function handleTabPress(next: Tab) {
    if (tab === next) {
      setScrollTick((prev) => ({ ...prev, [next]: prev[next] + 1 }));
    } else {
      setTab(next);
    }
  }

  function finishOnboarding(targetTab: Tab = "library") {
    void AsyncStorage.setItem(ONBOARD_KEY, "1");
    setOnboardStep(null);
    setTab(targetTab);
  }

  return (
    <>
      <StatusBar style={readerState || mode === "dark" ? "light" : "dark"} />
      <SafeAreaView
        style={[styles.root, { backgroundColor: readerState ? "#000" : colors.bg }]}
        edges={["top", "bottom"]}
      >
        {readerState && (
          <ReaderScreen
            key={readerState.chapter.id}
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
        )}
        {selectedManga && (
          <View style={readerState ? styles.hidden : styles.main}>
            <MangaDetailScreen
              manga={selectedManga}
              onBack={() => setSelectedManga(null)}
              onOpenReader={(manga, chapter, chapters) =>
                setReaderState({ manga, chapter, chapters })
              }
            />
          </View>
        )}
        {accountOpen && (
          <AccountScreen
            onBack={() => setAccountOpen(false)}
            onOpenDownloads={() => {
              setAccountOpen(false);
              setTab("downloads");
            }}
          />
        )}
        <View style={readerState || selectedManga || accountOpen ? styles.hidden : styles.main}>
          <View style={styles.content}>
            {tab === "library" && (
              <LibraryScreen
                onOpenManga={(m) => setSelectedManga(m)}
                onOpenReader={(manga, chapter) =>
                  setReaderState({ manga, chapter })
                }
                onGoBrowse={() => setTab("browse")}
                onOpenAccount={() => setAccountOpen(true)}
                scrollToTopTick={scrollTick.library}
              />
            )}
            {tab === "updates" && (
              <UpdatesScreen
                onOpenReader={(manga, chapter) =>
                  setReaderState({ manga, chapter })
                }
                onOpenAccount={() => setAccountOpen(true)}
                scrollToTopTick={scrollTick.updates}
              />
            )}
            {tab === "downloads" && (
              <DownloadsScreen
                onOpenSeries={(sourceId, mangaId, title, coverUrl) =>
                  setSelectedManga({ id: mangaId, sourceId, title, coverUrl })
                }
                onOpenReader={(manga, chapter) =>
                  setReaderState({ manga, chapter })
                }
                onOpenAccount={() => setAccountOpen(true)}
                scrollToTopTick={scrollTick.downloads}
              />
            )}
            {tab === "history" && (
              <HistoryScreen
                onOpenReader={(manga, chapter) =>
                  setReaderState({ manga, chapter })
                }
                onOpenManga={(m) => setSelectedManga(m)}
                onOpenAccount={() => setAccountOpen(true)}
                scrollToTopTick={scrollTick.history}
              />
            )}
            {tab === "browse" && (
              <BrowseScreen
                onOpenManga={(m) => setSelectedManga(m)}
                onOpenAccount={() => setAccountOpen(true)}
                scrollToTopTick={scrollTick.browse}
              />
            )}
          </View>

          <View
            style={[
              styles.tabBar,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
              },
            ]}
          >
            {(
              [
                ["library", "Library", BookMarked],
                ["updates", "Updates", Sparkles],
                ["downloads", "Downloads", Download],
                ["history", "History", Clock],
                ["browse", "Browse", Compass],
              ] as const
            ).map(([key, label, Icon]) => {
              const active = tab === key;
              const color = active ? colors.accent : colors.textSecondary;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => handleTabPress(key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={styles.tabItem}
                >
                  <View style={[styles.tabIcon, { backgroundColor: active ? colors.accentSoft : "transparent" }]}>
                    <Icon size={22} strokeWidth={active ? 2.4 : 1.9} color={color} />
                  </View>
                  <Text
                    style={[
                      styles.tabLabel,
                      { color },
                      active && styles.tabLabelActive,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </SafeAreaView>

      {/* First Launch 3-Step Onboarding */}
      {!booting && onboardStep !== null && (
        <View style={[StyleSheet.absoluteFill, styles.onboardWrap, { backgroundColor: colors.bg }]}>
          <View style={[styles.onboardCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {onboardStep === 1 && (
              <>
                <Text style={[styles.onboardStep, { color: colors.accent }]}>
                  Step 1 of 3
                </Text>
                <Text style={[styles.onboardTitle, { color: colors.text }]}>
                  All your sources in one place
                </Text>
                <Text style={[styles.onboardSub, { color: colors.textSecondary }]}>
                  WeebCentral, Asura Scans, Thunderscans, Webtoons, and MangaDex are enabled and ready.
                </Text>
                <TouchableOpacity
                  onPress={() => setOnboardStep(2)}
                  style={[styles.onboardBtn, { backgroundColor: colors.accent }]}
                >
                  <Text style={{ color: colors.textOnAccent, fontWeight: "700" }}>
                    Continue
                  </Text>
                </TouchableOpacity>
              </>
            )}
            {onboardStep === 2 && (
              <>
                <Text style={[styles.onboardStep, { color: colors.accent }]}>
                  Step 2 of 3
                </Text>
                <Text style={[styles.onboardTitle, { color: colors.text }]}>
                  Bring your list (optional)
                </Text>
                <Text style={[styles.onboardSub, { color: colors.textSecondary }]}>
                  Connect AniList or import a CSV to bring your reading progress right in.
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    void Linking.openURL(getAniListOAuthUrl("mobile"));
                    finishOnboarding("library");
                  }}
                  style={[styles.onboardBtn, { backgroundColor: colors.accent }]}
                >
                  <Text style={{ color: colors.textOnAccent, fontWeight: "700" }}>
                    Connect AniList
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    finishOnboarding("library");
                    setAccountOpen(true);
                  }}
                  style={[styles.onboardBtnAlt, { borderColor: colors.border }]}
                >
                  <Text style={{ color: colors.text, fontWeight: "600" }}>
                    Import CSV
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setOnboardStep(3)} style={{ alignSelf: "center", padding: 8 }}>
                  <Text style={{ color: colors.textSecondary, fontWeight: "600" }}>Skip</Text>
                </TouchableOpacity>
              </>
            )}
            {onboardStep === 3 && (
              <>
                <Text style={[styles.onboardStep, { color: colors.accent }]}>
                  Step 3 of 3
                </Text>
                <Text style={[styles.onboardTitle, { color: colors.text }]}>
                  Add your first series
                </Text>
                <Text style={[styles.onboardSub, { color: colors.textSecondary }]}>
                  Explore popular manga, manhwa, and manhua or jump into your library.
                </Text>
                <TouchableOpacity
                  onPress={() => finishOnboarding("browse")}
                  style={[styles.onboardBtn, { backgroundColor: colors.accent }]}
                >
                  <Text style={{ color: colors.textOnAccent, fontWeight: "700" }}>
                    Browse series
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      )}

      {booting && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.splashOverlay,
            { backgroundColor: colors.bg, opacity: fadeAnim },
          ]}
        >
          <View style={[styles.splashLogo, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.splashK, { color: colors.accent }]}>K</Text>
          </View>
          <Text style={[styles.splashTitle, { color: colors.text }]}>
            KuroReader
          </Text>
          <ActivityIndicator size="small" color={colors.accent} style={{ marginTop: 16 }} />
        </Animated.View>
      )}
    </>
  );
}

export default function App() {
  const auth = useAuthState();
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthContext.Provider value={auth}>
          <AppInner />
        </AuthContext.Provider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hidden: { display: "none" },
  main: { flex: 1 },
  content: { flex: 1 },
  tabBar: {
    flexDirection: "row",
    borderTopWidth: 1,
    paddingVertical: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    minHeight: 48,
  },
  tabIcon: { overflow: "hidden", width: 54, height: 32, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  tabLabel: { fontSize: 11, fontWeight: "500" },
  tabLabelActive: { fontWeight: "700" },
  onboardWrap: {
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    zIndex: 900,
  },
  onboardCard: {
    width: "100%",
    borderRadius: 28,
    borderWidth: 1,
    padding: 24,
    gap: 12,
  },
  onboardStep: { fontSize: 12, fontWeight: "700" },
  onboardTitle: { letterSpacing: -0.7, fontSize: 26, fontWeight: "700" },
  onboardSub: { fontSize: 14, lineHeight: 20 },
  onboardBtn: {
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  onboardBtnAlt: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  splashOverlay: {
    alignItems: "center",
    justifyContent: "center",
    zIndex: 999,
  },
  splashLogo: {
    width: 72,
    height: 72,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  splashK: { fontSize: 38, fontWeight: "800" },
  splashTitle: { fontSize: 20, fontWeight: "700" },
});