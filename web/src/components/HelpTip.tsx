/**
 * Help toggle: a question-mark button that shows a short explanation under the
 * field label. A click (or Enter/Space) pins it open until a second click,
 * Esc or a click elsewhere; on pointer devices, resting on the button for
 * 400 ms also shows it until the pointer leaves.
 *
 * The text is reference material, not a requirement, so the field also links
 * to it through `describedById`: screen-reader users hear it with the input
 * without opening the bubble.
 */

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { QuestionIcon } from "./icons";

/** Delay before a hovered tip opens, so a passing pointer doesn't flash it. */
const HOVER_DELAY_MS = 400;
/** Grace period for moving the pointer from the button onto the bubble. */
const LEAVE_DELAY_MS = 120;

export function HelpTip({
  label,
  children,
  describedById,
}: {
  /** Accessible name of the button, e.g. "How to get a webhook URL". */
  label: string;
  children: ReactNode;
  /** Id for a visually hidden copy of the text, for the field's aria-describedby. */
  describedById?: string;
}) {
  const bubbleId = useId();
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const open = pinned || hovered;
  const wrapper = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!pinned) return;
    function onPointerDown(event: PointerEvent) {
      if (!wrapper.current?.contains(event.target as Node)) setPinned(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [pinned]);

  function hoverSoon(next: boolean) {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => setHovered(next),
      next ? HOVER_DELAY_MS : LEAVE_DELAY_MS,
    );
  }

  return (
    <span
      ref={wrapper}
      className="inline-flex"
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") hoverSoon(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") hoverSoon(false);
      }}
    >
      <button
        type="button"
        className="help-toggle"
        aria-label={label}
        aria-expanded={open}
        aria-controls={bubbleId}
        onClick={() => {
          window.clearTimeout(timer.current);
          setHovered(false);
          setPinned((was) => !was);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && open) {
            // Keeps a surrounding dialog or panel open: this Esc only closes the tip.
            event.preventDefault();
            event.stopPropagation();
            setPinned(false);
            setHovered(false);
          }
        }}
      >
        <QuestionIcon size={16} />
      </button>
      <span id={bubbleId} className="help-bubble" hidden={!open}>
        {children}
      </span>
      {describedById ? (
        <span id={describedById} className="sr-only">
          {children}
        </span>
      ) : null}
    </span>
  );
}
