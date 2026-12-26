/**
 * Browser script of the static pages, which are complete without it. It runs the
 * theme switch, hidden until this has set it to the theme on screen, and
 * scrolls the menu to the current page where the menu is taller than the screen.
 *
 * The styles are linked in page.html and not imported here: a page would show
 * without them until this script has run.
 */

import { applySavedTheme, isDark, setThemePreference, subscribeToSystemTheme, subscribeToTheme } from "../lib/theme-store";

applySavedTheme();

const button = document.querySelector<HTMLButtonElement>(".docs-switch > button");
if (button) {
  const show = () => {
    const dark = isDark();
    button.toggleAttribute("data-on", dark);
    button.setAttribute("aria-checked", String(dark));
    button.title = dark ? "Switch to light theme" : "Switch to dark theme";
  };
  show();
  subscribeToTheme(show);
  subscribeToSystemTheme(show);
  button.addEventListener("click", () => setThemePreference(isDark() ? "light" : "dark"));
  // Reading a size applies the state above first, so the thumb does not slide into place on load.
  void button.offsetWidth;
  button.parentElement!.setAttribute("data-ready", "");
}

const menu = document.querySelector<HTMLElement>(".docs-menu");
const current = menu?.querySelector<HTMLElement>("[aria-current]");
if (menu && current) {
  const hidden = current.offsetTop + current.offsetHeight - menu.clientHeight;
  // With some room below, so that the next pages are in view too.
  if (hidden > 0) menu.scrollTop = hidden + 80;
}
