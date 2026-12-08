/**
 * Theme preference: follow the system (default), or force Paper or Ink.
 *
 * The choice is a per-browser display preference, so it is kept in
 * localStorage under one fixed key and holds only "light" or "dark". It is
 * applied as data-theme on <html>, which the CSS tokens in styles.css read.
 * Storage can be unavailable (private mode, blocked site data); the choice
 * then lasts for this page view only.
 *
 * Every control reads one shared preference, so the header switch and the
 * Account page always agree.
 *
 * Switching crossfades the page through the View Transitions API where the
 * browser has it (the duration and the reduced-motion rule live in
 * styles.css); elsewhere the new theme applies at once.
 */

import { useCallback, useSyncExternalStore } from "react";

export type ThemePreference = "system" | "light" | "dark";

const KEY = "syncro.theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Holds the choice when storage refuses it. */
let unsaved: ThemePreference | null = null;
const listeners = new Set<() => void>();

function read(): ThemePreference {
  if (unsaved) return unsaved;
  try {
    // eslint-disable-next-line no-restricted-globals -- display preference only; never tokens or data
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

function apply(preference: ThemePreference): void {
  const root = document.documentElement;
  if (preference === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", preference);
  syncBrowserBar();
}

/**
 * Matches a phone browser's toolbar to the page background, read from the
 * live --bg token so the colours stay in the token file. Runs again on the
 * next frame if the stylesheet hasn't applied yet.
 */
function syncBrowserBar(retry = true): void {
  const colour = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  if (!colour) {
    if (retry) requestAnimationFrame(() => syncBrowserBar(false));
    return;
  }
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.append(meta);
  }
  meta.content = colour;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Applies the saved preference; call once before the first render. */
export function applySavedTheme(): void {
  apply(read());
  // Following the system: the toolbar follows a system theme change too.
  window.matchMedia?.(DARK_QUERY).addEventListener("change", () => syncBrowserBar());
}

export function setThemePreference(next: ThemePreference): void {
  try {
    // eslint-disable-next-line no-restricted-globals -- display preference only; never tokens or data
    if (next === "system") localStorage.removeItem(KEY);
    // eslint-disable-next-line no-restricted-globals -- display preference only; never tokens or data
    else localStorage.setItem(KEY, next);
    unsaved = null;
  } catch {
    unsaved = next;
  }
  const commit = () => {
    apply(next);
    for (const listener of listeners) listener();
  };
  if (typeof document.startViewTransition === "function") document.startViewTransition(commit);
  else commit();
}

export function useThemePreference(): [ThemePreference, (next: ThemePreference) => void] {
  const preference = useSyncExternalStore(subscribe, read);
  const update = useCallback((next: ThemePreference) => setThemePreference(next), []);
  return [preference, update];
}

function subscribeSystem(listener: () => void): () => void {
  const query = window.matchMedia?.(DARK_QUERY);
  query?.addEventListener("change", listener);
  return () => query?.removeEventListener("change", listener);
}

function systemIsDark(): boolean {
  return window.matchMedia?.(DARK_QUERY).matches ?? false;
}

/** Whether Ink is showing now: the forced choice, or the system's when following it. */
export function useIsDark(): boolean {
  const [preference] = useThemePreference();
  const systemDark = useSyncExternalStore(subscribeSystem, systemIsDark);
  return preference === "system" ? systemDark : preference === "dark";
}
