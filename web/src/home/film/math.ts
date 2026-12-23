/** Easing, interpolation and scroll helpers of the landing page's film. */

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Progress of v through [a, b], clamped to 0..1. */
export const span = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const outQuint = (t: number) => 1 - (1 - t) ** 5;
export const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export type Key = readonly [number, ...number[]];

/**
 * Smooth curve through keys of [position, ...values]. Tangents come from the
 * neighbouring keys, so a camera glides through each key and does not stop.
 */
export function spline(p: number, keys: readonly Key[]): number[] {
  const last = keys.length - 1;
  if (p <= keys[0][0]) return keys[0].slice(1);
  if (p >= keys[last][0]) return keys[last].slice(1);
  let i = 0;
  while (p > keys[i + 1][0]) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const before = keys[Math.max(0, i - 1)];
  const after = keys[Math.min(last, i + 2)];
  const h = b[0] - a[0];
  const t = (p - a[0]) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  return a.slice(1).map((av, k) => {
    const c = k + 1;
    const bv = b[c];
    // A flat or reversing neighbour gets a zero tangent, so values never overshoot.
    const slope = (l: Key, m: Key, r: Key) => {
      if (l === m || m === r) return 0;
      const d0 = (m[c] - l[c]) / (m[0] - l[0]);
      const d1 = (r[c] - m[c]) / (r[0] - m[0]);
      return d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1);
    };
    const m0 = slope(before, a, b) * h;
    const m1 = slope(a, b, after) * h;
    return (2 * t3 - 3 * t2 + 1) * av + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * bv + (t3 - t2) * m1;
  });
}

export const prefersReduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Follows the scroll position like a critically damped spring: speed changes
 * smoothly as well as position, so a wheel's steps read as one move. Sleeps
 * once it has caught up, and says so with `moving`.
 */
export function followScroll(onFrame: (y: number, moving: boolean) => void): {
  stop: () => void;
  hold: (on: boolean) => void;
  /** Whether another frame is on its way. */
  running: () => boolean;
} {
  const STIFF = 15;
  let y = scrollY;
  let speed = 0;
  let raf = 0;
  let prev = 0;
  const direct = prefersReduced();
  // Held: something else, such as a drag, is moving the page and wants it followed to the pixel.
  let held = false;
  const step = (now: number) => {
    raf = 0;
    const dt = Math.min(0.05, (now - (prev || now - 16)) / 1000);
    prev = now;
    const target = scrollY;
    if (direct || held) {
      y = target;
      speed = 0;
    } else {
      const gap = y - target;
      const k = (speed + STIFF * gap) * dt;
      const fall = Math.exp(-STIFF * dt);
      speed = (speed - STIFF * k) * fall;
      y = target + (gap + k) * fall;
      if (Math.abs(y - target) < 0.25 && Math.abs(speed) < 4) y = target;
    }
    const moving = y !== target;
    onFrame(y, moving || held);
    if (moving) raf = requestAnimationFrame(step);
    else {
      prev = 0;
      speed = 0;
    }
  };
  const wake = () => {
    raf ||= requestAnimationFrame(step);
  };
  addEventListener("scroll", wake, { passive: true });
  addEventListener("resize", wake);
  wake();
  return {
    running: () => raf !== 0,
    hold: (on) => {
      if (on && !held) scrollTo({ top: y, behavior: "instant" });
      held = on;
      wake();
    },
    stop: () => {
      cancelAnimationFrame(raf);
      removeEventListener("scroll", wake);
      removeEventListener("resize", wake);
    },
  };
}

/**
 * For long sums: awaited now and then, it hands the page back to the browser
 * whenever a slice of the work has taken a few milliseconds, so taps get through.
 */
export function pacer(slice = 5): () => Promise<void> {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < slice) return;
    await new Promise((r) => setTimeout(r));
    since = performance.now();
  };
}

/** Document offset of an element, ignoring transforms. */
export function docTop(el: HTMLElement): number {
  let y = 0;
  let n: HTMLElement | null = el;
  while (n) {
    y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return y;
}

/** Runs onStep(eased 0..1) over ms. Returns a cancel function. */
export function play(ms: number, ease: (t: number) => number, onStep: (t: number) => void, onDone?: () => void) {
  let raf = 0;
  let start = 0;
  const tick = (now: number) => {
    start ||= now;
    const t = clamp((now - start) / ms);
    onStep(ease(t));
    if (t < 1) raf = requestAnimationFrame(tick);
    else onDone?.();
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
