/**
 * Applies a saved light or dark theme before a docs page or the app is painted,
 * so that it does not flash in the other one, and marks the way to the sign-in
 * page, which starts on the landing page's night (see styles.css). It is a file
 * of its own, loaded in <head>, because the Content Security Policy allows no
 * inline script.
 *
 * The key and its values are those of src/lib/theme-store.ts.
 */
try {
  // eslint-disable-next-line no-restricted-globals -- display preference only
  const theme = localStorage.getItem("syncro.theme");
  if (theme === "light" || theme === "dark") document.documentElement.setAttribute("data-theme", theme);
} catch {
  // Storage can be blocked. The page then follows the system's theme.
}
if (location.pathname === "/sign-in") document.documentElement.setAttribute("data-sign-in", "");
