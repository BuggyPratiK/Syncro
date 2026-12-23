/**
 * Motion tokens for the dashboard, mirrored as CSS variables in styles.css
 * (--duration-*, --ease-*, --stagger-step). Components use these names and
 * never raw durations or custom curves.
 *
 * Motion only explains a state change the app has confirmed: a real response,
 * or rows a refresh actually returned. With reduced motion on, movement is
 * replaced by a fade or by nothing.
 */

/** Durations in milliseconds. */
export const duration = {
  /** Press feedback. */
  press: 80,
  /** Hover, fades, colour. */
  fast: 150,
  /** Expand and collapse, crossfades. */
  base: 200,
  /** Panels and sheets. */
  sheet: 240,
  /** Rule drawing. */
  rule: 280,
  /** Numeral transitions and row ink-in. */
  count: 600,
} as const;

export const ease = {
  /** Entering. */
  out: "cubic-bezier(0.2, 0, 0, 1)",
  /** Moving. */
  inOut: "cubic-bezier(0.4, 0, 0.2, 1)",
  /** Exiting. */
  in: "cubic-bezier(0.4, 0, 1, 1)",
} as const;

/** List stagger: 30 ms per item, and only the first six items are staggered. */
export const stagger = { step: 30, max: 6 } as const;

/** Delay for the item at `index` in a staggered list; items past the cap share the last delay. */
export function staggerDelay(index: number): number {
  return Math.min(Math.max(index, 0), stagger.max - 1) * stagger.step;
}

/** Exits run at about 70 % of the matching enter duration. */
export function exitDuration(enter: number): number {
  return Math.round(enter * 0.7);
}

/**
 * True when the user asked the system for reduced motion. Read at the moment
 * an animation starts, so a change in system settings applies without a reload.
 */
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

/**
 * One clockwise turn of an icon as press feedback. It runs once per accepted
 * click, never as a spinner for a request; nothing under reduced motion.
 */
export function turnOnce(icon: SVGSVGElement | null) {
  if (!icon || prefersReducedMotion() || typeof icon.animate !== "function") return;
  icon.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], {
    duration: duration.count,
    easing: ease.out,
  });
}
