/**
 * One shared clock for relative times, ticking once a minute. Every
 * subscriber reads the same value, so rows never disagree, and a single
 * interval runs no matter how many rows are on screen (none when nothing
 * subscribes).
 */

import { useSyncExternalStore } from "react";

const TICK = 60_000;
let now = Date.now();
let timer: number | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (timer === undefined) {
    now = Date.now();
    timer = window.setInterval(() => {
      now = Date.now();
      for (const l of listeners) l();
    }, TICK);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== undefined) {
      window.clearInterval(timer);
      timer = undefined;
    }
  };
}

/** Milliseconds since the epoch, refreshed once a minute. */
export function useNow(): number {
  return useSyncExternalStore(subscribe, () => now);
}
