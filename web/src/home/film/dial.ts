/**
 * Makes the clock a handle for the night. It knows nothing about the page: it
 * turns drags and keys into minutes and hands them on. While the pointer is
 * down the time is the pointer; once it lifts, the time runs on at the speed it
 * was thrown and slows down. Anything the visitor does next catches it.
 */
import { clamp } from "./math";

export interface DialOptions {
  min: number;
  max: number;
  /** The time on show, and the time the page is heading for. */
  now: () => number;
  heading: () => number;
  /** Follow at once, as a hand on the clock should. */
  set: (min: number) => void;
  /** Travel there smoothly. */
  glide: (min: number) => void;
  hold: (on: boolean) => void;
  live: () => boolean;
  /** Called when the keyboard reaches the clock while it is out of sight. */
  reveal: () => void;
  perMinute: () => number;
  /** How far the clock gives when it is pulled past either end, in pixels. */
  give: (px: number) => void;
  reduced: boolean;
}

const SLOWING = 260;
const KEYS: Record<string, number> = { ArrowRight: 10, ArrowUp: 10, ArrowLeft: -10, ArrowDown: -10, PageUp: 60, PageDown: -60 };

/** Resistance that grows with the pull and never quite reaches its limit. */
const rubber = (px: number, limit = 26) => (Math.sign(px) * limit * Math.abs(px)) / (Math.abs(px) + limit * 3);

export function makeDial(el: HTMLElement, track: Element, o: DialOptions): () => void {
  let id = -1;
  let from = 0;
  let x0 = 0;
  let moved = false;
  let trail: { t: number; x: number }[] = [];
  let raf = 0;

  const rest = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    o.hold(false);
    el.removeAttribute("data-held");
  };

  const fling = (px: number) => {
    let v = px / o.perMinute();
    let min = clamp(o.now(), o.min, o.max);
    let prev = performance.now();
    const step = (now: number) => {
      const dt = Math.min(40, now - prev);
      prev = now;
      min += v * dt;
      v *= Math.exp(-dt / SLOWING);
      o.set(clamp(min, o.min, o.max));
      if (Math.abs(v) < 0.004 || min <= o.min || min >= o.max) rest();
      else raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };

  const down = (e: PointerEvent) => {
    if (id !== -1 || !e.isPrimary || e.button !== 0 || !o.live()) return;
    cancelAnimationFrame(raf);
    raf = 0;
    id = e.pointerId;
    x0 = e.clientX;
    moved = false;
    trail = [{ t: e.timeStamp, x: e.clientX }];
    from = clamp(o.now(), o.min, o.max);
    if (track.contains(e.target as Node)) {
      // Pressing the path itself goes to that hour first.
      from = clamp(o.min + (e.clientX - track.getBoundingClientRect().left) / o.perMinute(), o.min, o.max);
      o.glide(from);
    } else o.hold(true);
    el.setPointerCapture(id);
    el.setAttribute("data-held", "");
  };

  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - x0;
    // A finger that is about to scroll the page moves sideways a little first.
    if (!moved && Math.abs(dx) < (e.pointerType === "touch" ? 5 : 1)) return;
    if (!moved) {
      moved = true;
      o.hold(true);
      el.setAttribute("data-used", "");
    }
    trail = [...trail.filter((p) => e.timeStamp - p.t < 90), { t: e.timeStamp, x: e.clientX }];
    const want = from + dx / o.perMinute();
    const got = clamp(want, o.min, o.max);
    o.set(got);
    o.give(rubber((want - got) * o.perMinute()));
  };

  const up = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = -1;
    o.give(0);
    const a = trail[0];
    const speed = e.timeStamp - a.t > 8 && e.timeStamp - (trail.at(-1)?.t ?? 0) < 60 ? (e.clientX - a.x) / (e.timeStamp - a.t) : 0;
    if (moved && e.type === "pointerup" && !o.reduced && Math.abs(speed) > 0.08) {
      el.removeAttribute("data-held");
      fling(speed);
    } else rest();
  };

  const key = (e: KeyboardEvent) => {
    const to = e.key === "Home" ? o.min : e.key === "End" ? o.max : e.key in KEYS ? o.heading() + KEYS[e.key] : null;
    if (to === null || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (raf) rest();
    el.setAttribute("data-used", "");
    o.glide(clamp(Math.round(to), o.min, o.max));
  };

  const focus = () => {
    if (!o.live() && el.matches(":focus-visible")) o.reveal();
  };
  const catchIt = () => {
    if (raf) rest();
  };

  el.addEventListener("pointerdown", down);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  el.addEventListener("keydown", key);
  el.addEventListener("focus", focus);
  addEventListener("wheel", catchIt, { passive: true });
  // Anywhere on the page: a link pressed during a throw must not be scrolled away from.
  addEventListener("pointerdown", catchIt, { passive: true });
  addEventListener("keydown", catchIt);
  return () => {
    cancelAnimationFrame(raf);
    el.removeEventListener("pointerdown", down);
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerup", up);
    el.removeEventListener("pointercancel", up);
    el.removeEventListener("keydown", key);
    el.removeEventListener("focus", focus);
    removeEventListener("wheel", catchIt);
    removeEventListener("pointerdown", catchIt);
    removeEventListener("keydown", catchIt);
  };
}
