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

const DARK_COLORS: ThemeColors = {
  bg: "#121214",
  surface: "#1C1C20",
  surfaceAlt: "#26262C",
  border: "#2C2C33",
  text: "#ECECEE",
  textSecondary: "#A8A8B3",
  textMuted: "#747480",
  accent: "#FF8A65",
  textOnAccent: "#1A0A05",
  accentSoft: "rgba(255,138,101,0.15)",
};

const LIGHT_COLORS: ThemeColors = {
  bg: "#FBF9F7",
  surface: "#FFFFFF",
  surfaceAlt: "#F2EFEA",
  border: "#E6E1DC",
  text: "#1B1B1F",
  textSecondary: "#5C5C66",
  textMuted: "#84848F",
  accent: "#B23C17",
  textOnAccent: "#FFFFFF",
  accentSoft: "rgba(178,60,23,0.12)",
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