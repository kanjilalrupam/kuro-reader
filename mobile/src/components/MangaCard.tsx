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
const CARD_WIDTH = Math.floor((SCREEN_W - 32 - 24) / 3);

interface Props {
  manga: MangaItem;
  onPress: () => void;
  subtitle?: string;
}

function MangaCardInner({ manga, onPress, subtitle }: Props) {
  const { colors } = useTheme();
  const formatLabel = manga.isWebtoon ? "Manhwa" : "Manga";

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      style={styles.card}
    >
      <View style={[styles.coverWrap, { backgroundColor: colors.surfaceAlt }]}>
        {manga.coverUrl ? (
          <Image
            source={{ uri: manga.coverUrl, headers: manga.coverHeaders }}
            style={styles.cover}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.noCover}>
            <Text style={[styles.noCoverText, { color: colors.textMuted }]}>
              No Cover
            </Text>
          </View>
        )}
      </View>
      <Text numberOfLines={2} style={[styles.title, { color: colors.text }]}>
        {manga.title}
      </Text>
      <Text
        numberOfLines={1}
        style={[
          styles.sub,
          {
            color:
              subtitle === "In library" ? colors.accent : colors.textSecondary,
          },
        ]}
      >
        {subtitle ?? formatLabel}
      </Text>
    </TouchableOpacity>
  );
}

export const MangaCard = React.memo(MangaCardInner);

const styles = StyleSheet.create({
  card: {
    width: CARD_WIDTH,
    marginBottom: 14,
    gap: 5,
  },
  coverWrap: {
    width: CARD_WIDTH,
    aspectRatio: 2 / 3,
    borderRadius: 8,
    overflow: "hidden",
  },
  cover: { width: "100%", height: "100%" },
  noCover: { flex: 1, alignItems: "center", justifyContent: "center" },
  noCoverText: { fontSize: 11 },
  title: { fontSize: 12, fontWeight: "600", lineHeight: 16 },
  sub: { fontSize: 11 },
});