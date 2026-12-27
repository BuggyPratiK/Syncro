import { useCallback, useSyncExternalStore } from "react";

/** Width of Tailwind's `sm` breakpoint: below it, panels become full-screen sheets. */
export const SM_UP = "(min-width: 40rem)";
/** Width of Tailwind's `md` breakpoint: from it, tables show their destination column. */
export const MD_UP = "(min-width: 48rem)";

/** Subscribes to a media query; false where matchMedia is unavailable. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      if (typeof window.matchMedia !== "function") return () => {};
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => (typeof window.matchMedia === "function" ? window.matchMedia(query).matches : false),
    () => false,
  );
}
