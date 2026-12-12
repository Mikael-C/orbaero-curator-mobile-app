/**
 * Picks dark or light from the phone setting unless the Curator chose one in Profile (system / dark / light).
 * The choice is kept on the phone. Every screen reads its colours through useTheme(), so a change redraws it in place
 * without leaving the screen.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Appearance, useColorScheme } from "react-native";
import { getItem, setItem } from "@/lib/storage";
import { dark, light, type Palette, type Scheme } from "./tokens";

export type ThemePref = "system" | "dark" | "light";
const KEY = "orbaero_theme";

let active: Palette = Appearance.getColorScheme() === "light" ? light : dark;
/** The palette being drawn right now (for code outside React, such as the legacy colour map). */
export const activePalette = () => active;

interface ThemeValue {
  p: Palette;
  scheme: Scheme;
  pref: ThemePref;
  setPref: (pref: ThemePref) => void;
}

const ThemeContext = createContext<ThemeValue>({ p: active, scheme: active.scheme, pref: "system", setPref: () => undefined });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>("system");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    getItem(KEY)
      .then((v) => {
        if (v === "dark" || v === "light" || v === "system") setPrefState(v);
      })
      .finally(() => setReady(true));
  }, []);

  const setPref = useCallback((next: ThemePref) => {
    setPrefState(next);
    setItem(KEY, next).catch(() => undefined);
  }, []);

  const scheme: Scheme = pref === "system" ? (system === "light" ? "light" : "dark") : pref;
  const p = scheme === "light" ? light : dark;
  active = p;

  const value = useMemo(() => ({ p, scheme, pref, setPref }), [p, scheme, pref, setPref]);
  if (!ready) return null;
  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
