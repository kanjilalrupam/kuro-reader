import React from "react";
import {
  Dimensions,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useTheme } from "../theme";
import type { MangaItem } from "../types";

const SCREEN_W = Dimensions.get("window").width;
const CARD_WIDTH = Math.floor((SCREEN_W - 44) / 3);

interface Props {
  manga: MangaItem;
  onPress: () => void;
  subtitle?: string;
}

function MangaCardInner({ manga, onPress, subtitle }: Props) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <View style={[styles.coverWrap, { backgroundColor: colors.bg }]}>
        {manga.coverUrl ? (
          <Image
            source={{ uri: manga.coverUrl, headers: manga.coverHeaders }}
            style={styles.cover}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.noCover}>
            <Text style={styles.noCoverText}>No Cover</Text>
          </View>
        )}
        {manga.isWebtoon && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>WEBTOON</Text>
          </View>
        )}
      </View>
      <View style={styles.info}>
        <Text numberOfLines={2} style={[styles.title, { color: colors.text }]}>
          {manga.title}
        </Text>
        {(subtitle || manga.author) && (
          <Text numberOfLines={1} style={[styles.sub, { color: colors.textMuted }]}>
            {subtitle ?? manga.author}
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

export const MangaCard = React.memo(MangaCardInner);

const styles = StyleSheet.create({
  card: {
    width: CARD_WIDTH,
    margin: 4,
    borderRadius: 12,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#27272a",
    overflow: "hidden",
  },
  coverWrap: {
    aspectRatio: 3 / 4,
    width: "100%",
    backgroundColor: "#09090b",
  },
  cover: {
    width: "100%",
    height: "100%",
  },
  noCover: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  noCoverText: {
    color: "#52525b",
    fontSize: 11,
  },
  badge: {
    position: "absolute",
    top: 6,
    left: 6,
    backgroundColor: "rgba(124, 58, 237, 0.92)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeText: {
    color: "#ffffff",
    fontSize: 9,
    fontWeight: "700",
  },
  info: {
    padding: 8,
    gap: 2,
  },
  title: {
    color: "#f4f4f5",
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 16,
  },
  sub: {
    color: "#71717a",
    fontSize: 10,
  },
});