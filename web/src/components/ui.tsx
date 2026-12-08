/**
 * Shared layout and state components for the ruled editorial layout:
 * grouping by hairline rules, no cards, shadows or nested boxes.
 */

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
  type SelectHTMLAttributes,
} from "react";
import { describeError } from "../api/errors";
import { staggerDelay } from "../lib/motion";
import type { DiscardGuard } from "../lib/use-discard-guard";
import { useDocumentTitle } from "../lib/use-document-title";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { CaretDownIcon } from "./icons";
import { StatusMark } from "./StatusMark";

export function PageHeader({
  kicker,
  title,
  actions,
  children,
}: {
  /** Optional uppercase line above the title. */
  kicker?: string;
  title: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  useDocumentTitle(title);
  return (
    <header className="relative mb-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {kicker ? <p className="label">{kicker}</p> : null}
          <h1 className="font-serif text-[32px] leading-tight lg:text-[38px]">{title}</h1>
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-3">{actions}</div> : null}
      </div>
      {children}
    </header>
  );
}

/** Section label followed by a 1px ink rule. */
export function SectionHeader({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-ink pb-2">
      <h2 className="label">{children}</h2>
      {aside ? <div className="text-[13px] text-mu">{aside}</div> : null}
    </div>
  );
}

/** Inline failure line: glyph, plain cause, optional retry action. Never shows request data. */
export function ErrorLine({
  error,
  message,
  onRetry,
  retryLabel = "Try again",
}: {
  error?: unknown;
  /** Overrides the wording derived from `error`. */
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-er py-2.5 text-[13px] text-er"
    >
      <StatusMark kind="failed" label="Failed" />
      <span>{message ?? describeError(error)}</span>
      {onRetry ? (
        <button type="button" className="text-action tap-target text-er" onClick={onRetry}>
          {retryLabel}
        </button>
      ) : null}
    </div>
  );
}

/** Inline success confirmation; dismisses itself after about four seconds. */
export function SuccessLine({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 4000);
    return () => window.clearTimeout(timer);
  }, [onDone]);
  return (
    <p role="status" className="stamp flex items-center gap-2 text-[13px]">
      <StatusMark kind="ok" label={message} />
    </p>
  );
}

/**
 * Ruling skeleton: placeholder rows with the same rhythm as real rows. Their
 * rules draw in top to bottom and the text blocks breathe until data arrives;
 * no spinner or shimmer.
 */
export function LoadingRows({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-busy="true">
      <p role="status" className="py-2 text-[13px] text-mu">
        Loading…
      </p>
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="skeleton-row flex gap-6 py-2.75"
          aria-hidden="true"
          style={{ "--row-delay": `${staggerDelay(i)}ms` } as CSSProperties}
        >
          <span className="skeleton-block h-3.5 w-24" />
          <span className="skeleton-block h-3.5 w-48" />
          <span className="skeleton-block h-3.5 flex-1" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  steps,
  action,
}: {
  title: string;
  body: string;
  steps?: string[];
  action?: ReactNode;
}) {
  return (
    <section className="border-t border-ru py-8 sm:border sm:border-dashed sm:px-10 sm:py-12">
      <h2 className="font-serif text-[28px] leading-tight sm:text-[34px]">{title}</h2>
      <p className="mt-2 max-w-prose text-mu">{body}</p>
      {steps ? (
        <ol className="mt-6 max-w-prose">
          {steps.map((step, i) => (
            <li
              key={step}
              className="reveal flex gap-4 border-b border-ru py-2.5"
              style={{ "--i": i } as CSSProperties}
            >
              <span className="font-mono text-[12px] text-mu">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </section>
  );
}

export function Field({
  label,
  labelAside,
  hint,
  error,
  children,
  htmlFor,
}: {
  label: string;
  /** Sits beside the label, for example a help toggle. */
  labelAside?: ReactNode;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  htmlFor: string;
}) {
  const labelElement = (
    <label htmlFor={htmlFor} className="label">
      {label}
    </label>
  );
  return (
    <div className="flex flex-col gap-1.5">
      {labelAside ? (
        <div className="relative flex items-center gap-1">
          {labelElement}
          {labelAside}
        </div>
      ) : (
        labelElement
      )}
      <div className="field-control">{children}</div>
      {hint ? <p className="text-[12px] text-mu">{hint}</p> : null}
      {error ? (
        <p className="text-[12px] text-er" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * A count that rolls up or down when it changes (styles.css, `.roll`). The
 * first render does not animate, and tabular figures keep the width steady.
 */
export function RollingNumber({ value }: { value: number }) {
  const [shown, setShown] = useState<{ value: number; dir?: "up" | "down" }>({ value });
  // Adjusting state during render records the direction of the latest change.
  if (shown.value !== value) setShown({ value, dir: value > shown.value ? "up" : "down" });
  return (
    <span key={value} className="roll tabular-nums" data-dir={shown.dir}>
      {value}
    </span>
  );
}

/**
 * Native select with its own caret. The browser keeps the option list,
 * keyboard handling and phone picker; the caret turns over while the list is
 * open (styles.css).
 */
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="select-wrap">
      <select {...rest} className={className ? `input select ${className}` : "input select"}>
        {children}
      </select>
      <CaretDownIcon size={14} className="select-caret" />
    </span>
  );
}

/**
 * Confirmation that names the affected resource. Keep it mounted and toggle
 * `open` so it can animate out; focus starts on the safe choice (Cancel) and
 * returns to the opening control, or to `fallbackFocus` if that is gone.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
  returnFocus,
  fallbackFocus,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  returnFocus?: RefObject<HTMLElement | null>;
  fallbackFocus?: RefObject<HTMLElement | null>;
}) {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      open={open}
      onRequestClose={() => {
        if (!busy) onCancel();
      }}
      labelledBy={titleId}
      initialFocus={cancelRef}
      returnFocus={returnFocus}
      fallbackFocus={fallbackFocus}
    >
      <h2 id={titleId} className="font-serif text-[22px]">
        {title}
      </h2>
      <div className="mt-3 text-[14px]">{children}</div>
      <div className="mt-6 flex flex-wrap justify-end gap-4">
        <button
          ref={cancelRef}
          type="button"
          className="text-action tap-target"
          onClick={onCancel}
          disabled={busy}
        >
          {cancelLabel}
        </button>
        <Button variant={destructive ? "danger" : "primary"} onClick={onConfirm} pending={busy}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}

/**
 * Asks before unsaved changes are dropped by leaving (Esc, switching rows or
 * forms). An explicit Cancel discards without asking. Render it only while
 * `guard.asking` is true: it then closes at once on either choice, so the
 * form or sheet behind it controls where focus goes next.
 */
export function DiscardChangesDialog({ guard, subject }: { guard: DiscardGuard; subject: string }) {
  return (
    <ConfirmDialog
      open
      title={`Discard changes to ${subject}?`}
      confirmLabel="Discard changes"
      cancelLabel="Keep editing"
      destructive
      onConfirm={guard.discard}
      onCancel={guard.keep}
    >
      <p>Your changes haven’t been saved.</p>
    </ConfirmDialog>
  );
}

/** Explains why a control is unavailable instead of hiding it or faking success. */
export function DisabledNote({ children }: { children: ReactNode }) {
  return <p className="text-[12px] text-mu">{children}</p>;
}
