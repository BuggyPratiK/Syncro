/**
 * Copies a non-secret identifier (a delivery ID or commit SHA) to the
 * clipboard. Never use it for webhook URLs, masked or not.
 *
 * "Copy" and "Copied" share one grid cell, so the button keeps the width of
 * the longer label and nothing around it moves. "Copied" shows for 1.2 s and
 * is announced politely. If the browser refuses clipboard access, the label
 * does not change.
 */

import { useEffect, useRef, useState } from "react";
import { copyText } from "../lib/clipboard";

const SHOWN_MS = 1200;

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    if (!(await copyText(value))) return;
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), SHOWN_MS);
  }

  return (
    <>
      <button
        type="button"
        // 24px tall in the row; the invisible hit area reaches 44px on phones.
        className="text-action hit-area inline-grid min-h-6 items-center font-sans text-[12px] [--hit-y:-12px] sm:[--hit-y:-4px]"
        aria-label={label}
        onClick={() => void copy()}
      >
        <span className={`[grid-area:1/1] ${copied ? "invisible" : ""}`}>Copy</span>
        <span className={`[grid-area:1/1] ${copied ? "" : "invisible"}`} aria-hidden="true">
          Copied
        </span>
      </button>
      <span role="status" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
    </>
  );
}
