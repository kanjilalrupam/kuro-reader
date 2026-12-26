import React from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { BookOpen, X } from "lucide-react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme";

export function Artwork({ uri, headers, horizontal = false }: {
  uri: string; headers?: Record<string, string>; horizontal?: boolean;
}) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.art]}>
      {uri ? (
        <Image source={{ uri, headers }} style={[StyleSheet.absoluteFill, horizontal && { left: "34%" }]} />
      ) : <BookOpen color="#A297C2" size={36} />}
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="fade" x1="0%" y1="0%" x2={horizontal ? "100%" : "0%"} y2={horizontal ? "0%" : "100%"}>
            <Stop offset="0" stopColor="#12111E" stopOpacity={horizontal ? 1 : 0.32} />
            <Stop offset={horizontal ? "0.35" : "0.26"} stopColor="#12111E" stopOpacity={horizontal ? 1 : 0} />
            <Stop offset={horizontal ? "0.63" : "0.62"} stopColor="#12111E" stopOpacity={horizontal ? 0.77 : 0.80} />
            <Stop offset="1" stopColor="#12111E" stopOpacity={horizontal ? 0 : 1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#fade)" />
      </Svg>
    </View>
  );
}

export function FeedTabs<T extends string>({ labels, value, onSelect }: {
  labels: readonly T[]; value: T; onSelect: (key: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}
      contentContainerStyle={styles.tabs}>
      {labels.map(label => (
        <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: value === label }}
          onPress={() => onSelect(label)} style={styles.tab}>
          <Text style={{ color: value === label ? colors.accent : colors.textSecondary, fontSize: 14, fontWeight: "700" }}>
            {label}
          </Text>
          {value === label && <View style={[styles.underline, { backgroundColor: colors.accent }]} />}
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function FeedSheet({ title, onClose, children }: {
  title: string; onClose: () => void; children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable accessibilityLabel="Dismiss" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 12 }]}>
          <View style={[styles.handle, { backgroundColor: colors.textMuted }]} />
          <View style={styles.sheetHeading}>
            <Text numberOfLines={2} style={{ flex: 1, fontSize: 19, fontWeight: "800", color: colors.text }}>{title}</Text>
            <Pressable onPress={onClose} accessibilityLabel="Close" style={feed.icon}>
              <X size={21} color={colors.textSecondary} />
            </Pressable>
          </View>
          <ScrollView>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export const feed = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 8 },
  title: { flex: 1, fontSize: 30, fontWeight: "800", letterSpacing: -1 },
  icon: { width: 48, height: 48, justifyContent: "center", alignItems: "center" },
  section: { flexDirection: "row", alignItems: "center", gap: 9, marginTop: 20, marginBottom: 12 },
  label: { fontSize: 18, fontWeight: "700", letterSpacing: -0.4 },
  count: { fontSize: 12, fontWeight: "700", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 },
  empty: { alignItems: "center", paddingHorizontal: 22, paddingVertical: 72, gap: 12 },
});

const styles = StyleSheet.create({
  art: { backgroundColor: "#282439", alignItems: "center", justifyContent: "center" },
  tabs: { flexGrow: 1, gap: 27, paddingHorizontal: 18 },
  tab: { minHeight: 48, justifyContent: "center" },
  underline: { position: "absolute", bottom: 0, height: 3, left: 0, right: 0, borderRadius: 3 },
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "#0009" },
  sheet: { maxHeight: "84%", paddingHorizontal: 18, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  handle: { width: 38, height: 4, borderRadius: 2, alignSelf: "center", marginVertical: 12 },
  sheetHeading: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
});
