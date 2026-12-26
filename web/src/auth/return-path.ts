/**
 * Which screen to open after sign-in. The identity provider always returns to
 * `/callback`, so the screen the user was asked to sign in for is kept in
 * sessionStorage across the redirect.
 *
 * Only the app's own screens are accepted, on the way in and on the way out.
 * A stored value can therefore never lead to another site, and one-time codes
 * in the address of `/github/setup` are never stored.
 */

import { PATHS } from "../paths";

const KEY = "syncro.returnPath";
const SCREENS: string[] = [
  PATHS.onboarding,
  PATHS.repositories,
  PATHS.addRepositories,
  PATHS.activity,
  PATHS.destinations,
  PATHS.account,
];

/** Remembers `path` if it is a screen to return to, and forgets an earlier one if not. */
export function rememberReturnPath(path: string): void {
  try {
    if (SCREENS.includes(path)) sessionStorage.setItem(KEY, path);
    else sessionStorage.removeItem(KEY);
  } catch {
    // Storage unavailable: sign-in then ends on the app's start.
  }
}

/** Reads and removes the remembered screen; the app's start if there is none. */
export function takeReturnPath(): string {
  try {
    const path = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return path !== null && SCREENS.includes(path) ? path : PATHS.app;
  } catch {
    return PATHS.app;
  }
}
