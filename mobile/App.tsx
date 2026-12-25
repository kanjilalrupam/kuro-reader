import React, { useEffect, useState } from "react";
import { BackHandler, Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { supabase } from "./src/lib/supabase";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { BookMarked, Clock, Compass, Sparkles, User } from "lucide-react-native";
import { AccountScreen } from "./src/screens/AccountScreen";
import { BrowseScreen } from "./src/screens/BrowseScreen";
import { HistoryScreen } from "./src/screens/HistoryScreen";
import { LibraryScreen } from "./src/screens/LibraryScreen";
import { MangaDetailScreen } from "./src/screens/MangaDetailScreen";
import { ReaderScreen } from "./src/screens/ReaderScreen";
import { UpdatesScreen } from "./src/screens/UpdatesScreen";
import type { Chapter, MangaItem } from "./src/types";

type Tab = "library" | "browse" | "updates" | "history" | "account";

export default function App() {
  const [tab, setTab] = useState<Tab>("browse");
  const [selectedManga, setSelectedManga] = useState<MangaItem | null>(null);
  const [readerState, setReaderState] = useState<{
    manga: MangaItem;
    chapter: Chapter;
    chapters?: Chapter[];
  } | null>(null);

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
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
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
                />
              )}
              {tab === "account" && <AccountScreen />}
            </View>

            <View style={styles.tabBar}>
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
                    <Icon size={20} color={active ? "#818cf8" : "#71717a"} />
                    <Text
                      style={[
                        styles.tabLabel,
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
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#09090b" },
  main: { flex: 1 },
  content: { flex: 1 },
  tabBar: {
    height: 60,
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#27272a",
    backgroundColor: "#09090b",
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  tabLabel: { color: "#71717a", fontSize: 11, fontWeight: "600" },
  tabLabelActive: { color: "#818cf8" },
});