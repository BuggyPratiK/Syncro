/**
 * Modal dialog and full-screen sheet on the native <dialog> element.
 *
 * showModal() puts the dialog in the top layer and makes the rest of the page
 * inert, so focus cannot leave it. Radix-style primitives are not used: their
 * scroll lock inserts a <style> element, which the Content Security Policy
 * (style-src 'self') blocks.
 *
 * Behaviour:
 * - Esc asks the owner to close (`onRequestClose`), so an unsaved form can ask
 *   for confirmation first; the browser never closes the dialog on its own.
 * - On close, focus is returned in code to the control that opened the dialog
 *   (or `returnFocus`), and to `fallbackFocus` when that control no longer
 *   exists, for example a Deactivate button replaced by Reactivate. If the
 *   owner has already moved focus elsewhere (say, to a form it just opened),
 *   that focus is kept.
 * - Keep the component mounted and toggle `open`, so the exit animation can
 *   run. Unmounting closes it at once. `onClosed` fires once the exit has
 *   finished, so an owner can drop content it kept for the animation.
 * - Motion: on phones, dialogs and sheets slide up (`sheet` duration, exits at
 *   about 70 %); on wider screens dialogs fade. Reduced motion: fades only.
 */

import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { duration, ease, exitDuration, prefersReducedMotion } from "../lib/motion";

const PHONE = "(max-width: 39.99rem)";

export interface DialogProps {
  open: boolean;
  /** Esc or another close request; the owner decides whether to close. */
  onRequestClose: () => void;
  /** Id of the element that names the dialog. */
  labelledBy: string;
  /** "dialog": centred, a bottom sheet on phones. "sheet": full screen. */
  variant?: "dialog" | "sheet";
  /** Element to focus when the dialog opens; defaults to the first [autofocus] element, then the dialog. */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Element to focus after closing; defaults to the element focused when the dialog opened. */
  returnFocus?: RefObject<HTMLElement | null>;
  /** Used when the return target is no longer in the document. */
  fallbackFocus?: RefObject<HTMLElement | null>;
  /** After the dialog has closed and focus has been returned. */
  onClosed?: () => void;
  className?: string;
  children: ReactNode;
}

function canAnimate(el: Element): boolean {
  return typeof el.animate === "function";
}

function isPhone(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(PHONE).matches;
}

/** Keyframes for the dialog box; slide on phones unless reduced motion is on. */
function boxFrames(entering: boolean): Keyframe[] {
  const slide = isPhone() && !prefersReducedMotion();
  const hidden: Keyframe = slide ? { transform: "translateY(100%)" } : { opacity: 0 };
  const shown: Keyframe = slide ? { transform: "translateY(0)" } : { opacity: 1 };
  return entering ? [hidden, shown] : [shown, hidden];
}

function timing(entering: boolean): KeyframeAnimationOptions {
  const slide = isPhone() && !prefersReducedMotion();
  const enter = slide ? duration.sheet : duration.fast;
  return entering
    ? { duration: enter, easing: ease.out }
    : { duration: exitDuration(enter), easing: ease.in, fill: "forwards" };
}

function animateBackdrop(
  dialog: HTMLDialogElement,
  entering: boolean,
  options: KeyframeAnimationOptions,
) {
  try {
    dialog.animate(
      { opacity: entering ? [0, 1] : [1, 0] },
      { ...options, pseudoElement: "::backdrop" },
    );
  } catch {
    // Browsers without pseudo-element animation show the backdrop without a fade.
  }
}

export function Dialog({
  open,
  onRequestClose,
  labelledBy,
  variant = "dialog",
  initialFocus,
  returnFocus,
  fallbackFocus,
  onClosed,
  className,
  children,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const requestClose = useRef(onRequestClose);
  const closed = useRef(onClosed);
  useEffect(() => {
    requestClose.current = onRequestClose;
    closed.current = onClosed;
  });

  function restoreFocus(owned: boolean) {
    if (!owned) {
      opener.current = null;
      return;
    }
    const target = returnFocus?.current ?? opener.current;
    if (target?.isConnected) target.focus();
    else fallbackFocus?.current?.focus();
    opener.current = null;
  }
  const restore = useRef(restoreFocus);
  /** Closes the dialog and returns focus if focus was still the dialog's to give. */
  const closeAndRestore = (dialog: HTMLDialogElement) => {
    const active = document.activeElement;
    const owned = !active || active === document.body || dialog.contains(active);
    dialog.close();
    restore.current(owned);
  };
  useEffect(() => {
    restore.current = restoreFocus;
  });

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return undefined;
    if (open && !dialog.open) {
      const active = document.activeElement;
      opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
      dialog.showModal();
      const target =
        initialFocus?.current ?? dialog.querySelector<HTMLElement>("[autofocus]") ?? dialog;
      target.focus();
      if (canAnimate(dialog)) {
        dialog.animate(boxFrames(true), timing(true));
        animateBackdrop(dialog, true, timing(true));
      }
      return undefined;
    }
    if (!open && dialog.open) {
      const finish = () => {
        closeAndRestore(dialog);
        closed.current?.();
      };
      if (!canAnimate(dialog)) {
        finish();
        return undefined;
      }
      const exit = dialog.animate(boxFrames(false), timing(false));
      animateBackdrop(dialog, false, timing(false));
      let done = false;
      exit.onfinish = () => {
        done = true;
        exit.cancel();
        finish();
      };
      // Reopened before the exit finished: stop it and stay open.
      return () => {
        if (!done) exit.cancel();
      };
    }
    return undefined;
    // initialFocus is read only at the moment of opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Unmounted while open: close at once and still return focus.
  useEffect(() => {
    const dialog = ref.current;
    return () => {
      if (dialog?.open) closeAndRestore(dialog);
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      className={`${variant === "sheet" ? "sheet" : "dialog"}${className ? ` ${className}` : ""}`}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // Cancelling the keydown stops the browser's own close request, so
        // the owner always decides (an unsaved form may ask first).
        event.preventDefault();
        event.stopPropagation();
        requestClose.current();
      }}
      onCancel={(event) => {
        event.preventDefault();
        requestClose.current();
      }}
    >
      {children}
    </dialog>
  );
}
