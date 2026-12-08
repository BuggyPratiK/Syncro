/**
 * Paper / Ink switch for the top-right corner of the app.
 *
 * It flips between the two themes explicitly; "follow the system" stays on
 * the Account page. The square thumb slides to the chosen side and carries
 * that side's icon, which turns into place as it arrives. The page itself
 * crossfades through a view transition; the switch has its own transition
 * name so it keeps animating live instead of being crossfaded as a snapshot.
 */

import { setThemePreference, useIsDark } from "../lib/theme";
import { MoonIcon, SunIcon } from "./icons";

export function ThemeSwitch() {
  const dark = useIsDark();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark theme"
      title={dark ? "Switch to light theme" : "Switch to dark theme"}
      className="theme-switch"
      data-on={dark || undefined}
      onClick={() => setThemePreference(dark ? "light" : "dark")}
    >
      <SunIcon size={14} className="theme-switch-end" />
      <MoonIcon size={14} className="theme-switch-end" />
      <span className="theme-switch-thumb" aria-hidden="true">
        <SunIcon size={14} className="theme-switch-sun" />
        <MoonIcon size={14} className="theme-switch-moon" />
      </span>
    </button>
  );
}
