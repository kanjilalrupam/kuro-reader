import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useColorScheme } from "react-native";

export type AppearancePref = "system" | "dark" | "light";
export type ThemeMode = "dark" | "light";

export interface ThemeColors {
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  textOnAccent: string;
  accentSoft: string;
}

export const DARK_COLORS: ThemeColors = {
  bg: "#101016",
  surface: "#1B1B25",
  surfaceAlt: "#292937",
  border: "#333342",
  text: "#FAF9FF",
  textSecondary: "#C0BDCF",
  textMuted: "#A09DB3",
  accent: "#B8A5FF",
  textOnAccent: "#20143D",
  accentSoft: "#33294F",
};

const LIGHT_COLORS: ThemeColors = {
  bg: "#F7F7FC",
  surface: "#FFFFFF",
  surfaceAlt: "#EDECF5",
  border: "#E3E2EE",
  text: "#191827",
  textSecondary: "#58576D",
  textMuted: "#716E83",
  accent: "#6441D8",
  textOnAccent: "#FFFFFF",
  accentSoft: "#EBE6FF",
};

const THEME_KEY = "kuro.mobile.appearance.v3";

interface ThemeContextValue {
  preference: AppearancePref;
  mode: ThemeMode;
  colors: ThemeColors;
  setPreference: (pref: AppearancePref) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  preference: "system",
  mode: "dark",
  colors: DARK_COLORS,
  setPreference: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<AppearancePref>("system");

  useEffect(() => {
    AsyncStorage.getItem(THEME_KEY)
      .then((val) => {
        if (val === "light" || val === "dark" || val === "system") {
          setPreferenceState(val);
        }
      })
      .catch(() => {});
  }, []);

  const setPreference = useCallback((pref: AppearancePref) => {
    setPreferenceState(pref);
    void AsyncStorage.setItem(THEME_KEY, pref);
  }, []);

  const mode: ThemeMode =
    preference === "system"
      ? systemScheme === "light"
        ? "light"
        : "dark"
      : preference;

  const toggleTheme = useCallback(() => {
    const next: AppearancePref = mode === "dark" ? "light" : "dark";
    setPreference(next);
  }, [mode, setPreference]);

  const colors = mode === "dark" ? DARK_COLORS : LIGHT_COLORS;

  return (
    <ThemeContext.Provider
      value={{ preference, mode, colors, setPreference, toggleTheme }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}