/**
 * Seal: after the server confirms a write, the affected row or block gets an
 * accent bar that fills top to bottom, so the eye lands on what changed. Its
 * status glyph is stamped only when the write changed that status.
 *
 * Call `mark` only from the success path of a write; `clear` it together with
 * the success line. `n` changes on every mark, so a key built from it replays
 * the animation when the same row is saved twice in a row.
 */

import { useCallback, useState } from "react";

export interface Seal {
  id: string;
  n: number;
  /** The write changed the item's status (for example Paused to Active). */
  stamp: boolean;
}

export function useSeal() {
  const [seal, setSeal] = useState<Seal | null>(null);
  const mark = useCallback((id: string, stamp: boolean) => {
    setSeal((prev) => ({ id, n: (prev?.n ?? 0) + 1, stamp }));
  }, []);
  const clear = useCallback(() => setSeal(null), []);
  return { seal, mark, clear };
}
