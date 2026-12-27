/**
 * Copies a non-secret identifier, such as a delivery ID, to the clipboard. Never use it for webhook URLs, masked or not.
 *
 * "Copy", "Copied" and "Couldn't copy" share one grid cell, so the button
 * keeps the width of the longest label and nothing around it moves. The
 * result shows for 1.2 s and is announced politely; "Couldn't copy" means the
 * browser refused clipboard access.
 */

import { useEffect, useRef, useState } from "react";
import { copyText } from "../lib/clipboard";

const SHOWN_MS = 1200;

type Result = "copied" | "refused" | null;

const LABELS: Record<Exclude<Result, null>, string> = {
  copied: "Copied",
  refused: "Couldn’t copy",
};

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [result, setResult] = useState<Result>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    const ok = await copyText(value);
    setResult(ok ? "copied" : "refused");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setResult(null), SHOWN_MS);
  }

  return (
    <>
      <button
        type="button"
        // 24px tall in the row; the invisible hit area reaches 44px on phones.
        className="text-action hit-area inline-grid min-h-6 items-center justify-items-start font-sans text-[12px] [--hit-y:-12px] sm:[--hit-y:-4px]"
        aria-label={label}
        onClick={() => void copy()}
      >
        <span className={`[grid-area:1/1] ${result ? "invisible" : ""}`}>Copy</span>
        <span
          className={`[grid-area:1/1] ${result === "copied" ? "" : "invisible"}`}
          aria-hidden="true"
        >
          {LABELS.copied}
        </span>
        <span
          className={`[grid-area:1/1] text-er ${result === "refused" ? "" : "invisible"}`}
          aria-hidden="true"
        >
          {LABELS.refused}
        </span>
      </button>
      <span role="status" className="sr-only">
        {result ? LABELS[result] : ""}
      </span>
    </>
  );
}
