import React from "react";
import { StyleSheet, Text, TouchableOpacity } from "react-native";
import { User } from "lucide-react-native";
import { useAuth } from "../storage/store";
import { useTheme } from "../theme";

export function TopBarAvatar({ onPress }: { onPress: () => void }) {
  const { user, username } = useAuth();
  const { colors } = useTheme();
  const initial = (username || user?.email || "").trim()[0]?.toUpperCase();

  return (
    <TouchableOpacity
      hitSlop={5}
      onPress={onPress}
      accessibilityLabel="Account and settings"
      style={[
        styles.btn,
        {
          backgroundColor: user ? colors.accentSoft : colors.surface,
          borderColor: user ? colors.accentSoft : colors.border,
        },
      ]}
    >
      {initial ? (
        <Text style={[styles.initial, { color: colors.accent }]}>{initial}</Text>
      ) : (
        <User size={18} color={colors.textSecondary} />
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  initial: { fontSize: 17, fontWeight: "700" },
});