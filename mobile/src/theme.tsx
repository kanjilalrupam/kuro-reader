import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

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
  accentSoft: string;
}

const DARK_COLORS: ThemeColors = {
  bg: "#09090b",
  surface: "#18181b",
  surfaceAlt: "#27272a",
  border: "#27272a",
  text: "#ffffff",
  textSecondary: "#d4d4d8",
  textMuted: "#71717a",
  accent: "#4f46e5",
  accentSoft: "#818cf8",
};

const LIGHT_COLORS: ThemeColors = {
  bg: "#f8fafc",
  surface: "#ffffff",
  surfaceAlt: "#e2e8f0",
  border: "#e2e8f0",
  text: "#0f172a",
  textSecondary: "#334155",
  textMuted: "#64748b",
  accent: "#4f46e5",
  accentSoft: "#4f46e5",
};

const THEME_KEY = "kuro.mobile.theme.v1";

interface ThemeContextValue {
  mode: ThemeMode;
  colors: ThemeColors;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: "dark",
  colors: DARK_COLORS,
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>("dark");

  useEffect(() => {
    AsyncStorage.getItem(THEME_KEY)
      .then((val) => {
        if (val === "light" || val === "dark") setMode(val);
      })
      .catch(() => {});
  }, []);

  const toggleTheme = useCallback(() => {
    setMode((prev) => {
      const next: ThemeMode = prev === "dark" ? "light" : "dark";
      void AsyncStorage.setItem(THEME_KEY, next);
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        mode,
        colors: mode === "dark" ? DARK_COLORS : LIGHT_COLORS,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}