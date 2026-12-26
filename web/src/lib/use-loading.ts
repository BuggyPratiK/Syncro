/**
 * Timing shared by every loading placeholder.
 *
 * Opening a screen can pass through several waits in a row (session, workspace,
 * the screen's lists), each drawn by a different component. They share one
 * clock, so the visitor sees a single placeholder whose animation carries on
 * instead of starting again at every step.
 *
 * A placeholder stays invisible for the first moments, so a quick response shows
 * none at all. Once visible it is kept briefly, so it never just flashes.
 */

import { useEffect, useState } from "react";
import { duration } from "./motion";

/** Waits shorter than this show no placeholder. The CSS delay uses the same token. */
const APPEAR_AFTER = duration.base;
/** A placeholder that became visible stays at least this long. */
const MIN_VISIBLE = 300;
/** Placeholders this close together belong to the same wait. */
const SAME_WAIT = 100;
/** Long enough for the last staggered row to finish settling. */
const ARRIVE_FOR = duration.count;

let startedAt = 0;
let endedAt = Number.NEGATIVE_INFINITY;
let mounted = 0;

function waiting(now: number): boolean {
  return mounted > 0 || now - endedAt <= SAME_WAIT;
}

/** Milliseconds since the current wait began; starts a new wait if none is running. */
function joinWait(): number {
  const now = performance.now();
  if (!waiting(now)) startedAt = now;
  return now - startedAt;
}

function placeholderVisible(): boolean {
  const now = performance.now();
  return waiting(now) && now - startedAt >= APPEAR_AFTER;
}

function holdRemaining(): number {
  if (!placeholderVisible()) return 0;
  return Math.max(0, startedAt + APPEAR_AFTER + MIN_VISIBLE - performance.now());
}

/**
 * Counts the placeholder already in the page's HTML as the start of the first
 * wait, so the app's own placeholder carries its animation on.
 */
export function continueWaitOf(placeholder: Element | null): void {
  const began = placeholder?.getAnimations?.()[0]?.startTime;
  if (typeof began !== "number") return;
  startedAt = began;
  endedAt = performance.now();
}

/** For placeholders: how far into the wait this one was mounted, in milliseconds. */
export function useWaitElapsed(): number {
  const [elapsed] = useState(joinWait);
  useEffect(() => {
    mounted += 1;
    return () => {
      mounted -= 1;
      endedAt = performance.now();
    };
  }, []);
  return elapsed;
}

/**
 * For screens: `loading` while data is pending or its placeholder is being held,
 * then `arriving` for a moment if a placeholder was on screen, so the content can
 * settle in its place.
 */
export function useLoading(pending: boolean): { loading: boolean; arriving: boolean } {
  const [phase, setPhase] = useState<"loading" | "arriving" | "ready">(() =>
    pending || holdRemaining() > 0 ? "loading" : "ready",
  );
  // Nothing left to hold: switch in this same render, so the page never offers
  // its controls while the placeholder is still in the way of what they open.
  if (!pending && phase === "loading" && holdRemaining() === 0) {
    setPhase(placeholderVisible() ? "arriving" : "ready");
  }
  useEffect(() => {
    if (pending || phase === "ready") return;
    const timer =
      phase === "loading"
        ? window.setTimeout(() => setPhase("arriving"), holdRemaining())
        : window.setTimeout(() => setPhase("ready"), ARRIVE_FOR);
    return () => window.clearTimeout(timer);
  }, [pending, phase]);
  return { loading: pending || phase === "loading", arriving: phase === "arriving" };
}
