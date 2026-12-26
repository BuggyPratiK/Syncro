/**
 * Light / dark switch for the top-right corner of the app.
 *
 * It flips between the two themes explicitly; "follow the system" stays on
 * the Account page. The square thumb slides to the chosen side and carries
 * that side's icon, which turns into place as it arrives; then the sun's
 * rays stretch out, or the moon's two stars come out one after the other.
 * The page itself crossfades through a view transition; the switch has its
 * own transition name so it keeps animating live instead of being
 * crossfaded as a snapshot.
 */

import { useIsDark } from "../lib/theme";
import { setThemePreference } from "../lib/theme-store";
import { MoonIcon, SunIcon } from "./icons";

export function ThemeSwitch() {
  const dark = useIsDark();
  return <ThemeSwitchButton dark={dark} onClick={() => setThemePreference(dark ? "light" : "dark")} />;
}

/** The switch without its state. The docs pages have no React, so there a small script sets it. */
export function ThemeSwitchButton({ dark, onClick }: { dark: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark theme"
      title={dark ? "Switch to light theme" : "Switch to dark theme"}
      className="theme-switch"
      data-on={dark || undefined}
      onClick={onClick}
    >
      <SunIcon size={14} />
      <MoonIcon size={14} />
      <span className="theme-switch-thumb" aria-hidden="true">
        <ThumbSun />
        <ThumbMoonStars />
      </span>
    </button>
  );
}

/*
 * Phosphor Icons (regular weight, MIT licence) Sun and MoonStars, split into
 * parts so the rays and the stars can move on their own. The paths are the
 * originals, cut at their subpaths.
 */

function ThumbSun() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 256 256"
      fill="currentColor"
      focusable="false"
      className="theme-switch-sun"
    >
      <path d="M192,128a64,64,0,1,1-64-64A64.07,64.07,0,0,1,192,128Zm-16,0a48,48,0,1,0-48,48A48.05,48.05,0,0,0,176,128Z" />
      <path
        className="theme-switch-rays"
        d="M120,40V16a8,8,0,0,1,16,0V40a8,8,0,0,1-16,0ZM58.34,69.66A8,8,0,0,0,69.66,58.34l-16-16A8,8,0,0,0,42.34,53.66Zm0,116.68-16,16a8,8,0,0,0,11.32,11.32l16-16a8,8,0,0,0-11.32-11.32ZM192,72a8,8,0,0,0,5.66-2.34l16-16a8,8,0,0,0-11.32-11.32l-16,16A8,8,0,0,0,192,72Zm5.66,114.34a8,8,0,0,0-11.32,11.32l16,16a8,8,0,0,0,11.32-11.32ZM48,128a8,8,0,0,0-8-8H16a8,8,0,0,0,0,16H40A8,8,0,0,0,48,128Zm80,80a8,8,0,0,0-8,8v24a8,8,0,0,0,16,0V216A8,8,0,0,0,128,208Zm112-88H216a8,8,0,0,0,0,16h24a8,8,0,0,0,0-16Z"
      />
    </svg>
  );
}

function ThumbMoonStars() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 256 256"
      fill="currentColor"
      focusable="false"
      className="theme-switch-moon"
    >
      <path d="M216.77,153a8,8,0,0,1,1.43,8A96,96,0,1,1,95.07,37.8a8,8,0,0,1,10.6,9.06A88.07,88.07,0,0,0,209.14,150.33,8,8,0,0,1,216.77,153Zm-19.39,14.88c-1.79.09-3.59.14-5.38.14A104.11,104.11,0,0,1,88,64c0-1.79,0-3.59.14-5.38A80,80,0,1,0,197.38,167.86Z" />
      <path
        className="theme-switch-star"
        d="M240,96a8,8,0,0,1-8,8H216v16a8,8,0,0,1-16,0V104H184a8,8,0,0,1,0-16h16V72a8,8,0,0,1,16,0V88h16A8,8,0,0,1,240,96Z"
      />
      <path
        className="theme-switch-star"
        d="M144,56h8v8a8,8,0,0,0,16,0V56h8a8,8,0,0,0,0-16h-8V32a8,8,0,0,0-16,0v8h-8a8,8,0,0,0,0,16Z"
      />
    </svg>
  );
}
