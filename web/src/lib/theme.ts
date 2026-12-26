/** React hooks for the theme preference; the rules are in theme-store.ts. */

import { useCallback, useSyncExternalStore } from "react";
import {
  isDark,
  readThemePreference,
  setThemePreference,
  subscribeToSystemTheme,
  subscribeToTheme,
  type ThemePreference,
} from "./theme-store";

export function useThemePreference(): [ThemePreference, (next: ThemePreference) => void] {
  const preference = useSyncExternalStore(subscribeToTheme, readThemePreference);
  const update = useCallback((next: ThemePreference) => setThemePreference(next), []);
  return [preference, update];
}

function subscribeToBoth(listener: () => void): () => void {
  const stop = [subscribeToTheme(listener), subscribeToSystemTheme(listener)];
  return () => stop.forEach((end) => end());
}

/** Whether Ink is showing now. */
export function useIsDark(): boolean {
  return useSyncExternalStore(subscribeToBoth, isDark);
}
