/**
 * Guards a form with unsaved changes. `attempt(leave)` runs `leave` straight
 * away when the form is clean; when it is dirty it holds `leave` and sets
 * `asking`, so the caller can render a confirmation. While dirty, closing or
 * reloading the tab also asks (the browser shows its own prompt).
 */

import { useCallback, useEffect, useRef, useState } from "react";

export interface DiscardGuard {
  asking: boolean;
  attempt: (leave: () => void) => void;
  discard: () => void;
  keep: () => void;
}

export function useDiscardGuard(dirty: boolean): DiscardGuard {
  const pending = useRef<(() => void) | null>(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const attempt = useCallback(
    (leave: () => void) => {
      if (!dirty) {
        leave();
        return;
      }
      pending.current = leave;
      setAsking(true);
    },
    [dirty],
  );

  const discard = useCallback(() => {
    const leave = pending.current;
    pending.current = null;
    setAsking(false);
    leave?.();
  }, []);

  const keep = useCallback(() => {
    pending.current = null;
    setAsking(false);
  }, []);

  return { asking, attempt, discard, keep };
}
