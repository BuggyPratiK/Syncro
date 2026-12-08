/**
 * Activity: the workspace's GitHub deliveries, newest first, with cursor
 * paging. Ignored deliveries are not listed by the API, and per-notification
 * detail is not available yet, so an expanded row shows the delivery's own
 * stored summary and (masked) error text.
 *
 * There is no realtime channel. Refresh re-reads the loaded pages; only rows
 * that the refresh actually returned for the first time get the Ink-in
 * highlight, and the "Updated" line reports what changed.
 *
 * Keyboard (only while focus is on a row, so the keys never act globally):
 * j and k move between rows, Enter expands, c copies the row's short commit
 * SHA, Esc collapses.
 */

import type { DeliveryDto } from "@contracts";
import { useCallback, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { useDeliveries } from "../api/queries";
import { Button } from "../components/Button";
import { CopyButton } from "../components/CopyButton";
import { ArrowClockwiseIcon } from "../components/icons";
import { Shell } from "../components/Shell";
import { StatusMark } from "../components/StatusMark";
import { EmptyState, ErrorLine, LoadingRows, PageHeader, SuccessLine } from "../components/ui";
import { copyText } from "../lib/clipboard";
import { describeEvent, formatRelative, formatTime, formatUtc } from "../lib/format";
import { duration, ease, prefersReducedMotion } from "../lib/motion";
import { deliveryStatus } from "../lib/status";
import { useNow } from "../lib/use-now";
import { useWorkspace } from "../workspace/workspace-context";

/** Leading characters of the delivery ID shown in the row; the detail has it in full. */
const SHORT_ID = 8;
const KEY_NOTE_MS = 1200;

export function ActivityPage() {
  const { workspaceId } = useWorkspace();
  const deliveries = useDeliveries(workspaceId);
  const now = useNow();
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [updated, setUpdated] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<Error | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [keyNote, setKeyNote] = useState("");
  const keyNoteTimer = useRef<number | undefined>(undefined);
  const refreshIcon = useRef<SVGSVGElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const clearUpdated = useCallback(() => setUpdated(null), []);

  const items = deliveries.data?.pages.flatMap((p) => p.items) ?? [];

  async function refresh() {
    const before = new Set(items.map((d) => d.deliveryId));
    setRefreshing(true);
    setRefreshError(null);
    setUpdated(null);
    const result = await deliveries.refetch();
    setRefreshing(false);
    if (result.isError || !result.data) {
      setRefreshError(result.error ?? new Error("Refresh failed"));
      return;
    }
    const added = result.data.pages
      .flatMap((p) => p.items)
      .filter((d) => !before.has(d.deliveryId));
    setFresh(added.map((d) => d.deliveryId));
    setUpdated(added.length === 0 ? "Updated · nothing new" : `Updated · ${added.length} new`);
  }

  const header = (
    <PageHeader
      title="Activity"
      actions={
        deliveries.data ? (
          // The "Updated" line is out of the flow, so showing and clearing it
          // never moves the list below: from sm up it hangs to the left of
          // Refresh; on phones it drops into the slot reserved at the bottom of
          // the header.
          <div className="sm:relative">
            {updated ? (
              <div className="absolute bottom-0 left-0 whitespace-nowrap sm:bottom-auto sm:left-auto sm:right-full sm:top-1/2 sm:mr-4 sm:-translate-y-1/2">
                <SuccessLine message={updated} onDone={clearUpdated} />
              </div>
            ) : null}
            <Button
              className="inline-flex items-center gap-2"
              onClick={() => {
                turnOnce(refreshIcon.current);
                void refresh();
              }}
              pending={refreshing}
            >
              <ArrowClockwiseIcon ref={refreshIcon} size={16} />
              Refresh
            </Button>
          </div>
        ) : null
      }
    >
      <p className="mt-2 text-[13px] text-mu">
        GitHub events Syncro processed for your repositories, newest first. Events Syncro ignores
        (for example on unwatched branches) aren’t listed.
      </p>
      {/* Phones have no room beside Refresh: the "Updated" line's slot. */}
      <div aria-hidden="true" className="h-7 sm:hidden" />
      {refreshError ? (
        <div className="mt-3">
          <ErrorLine error={refreshError} onRetry={() => void refresh()} />
        </div>
      ) : null}
    </PageHeader>
  );

  if (deliveries.isPending) {
    return (
      <Shell>
        {header}
        <LoadingRows />
      </Shell>
    );
  }
  if (deliveries.isError && !deliveries.data) {
    return (
      <Shell>
        {header}
        <ErrorLine error={deliveries.error} onRetry={() => void deliveries.refetch()} />
      </Shell>
    );
  }

  if (items.length === 0) {
    return (
      <Shell>
        {header}
        <EmptyState
          title="No activity yet"
          body="Activity appears here after GitHub sends Syncro a push or pull request from a connected repository."
          steps={[
            "Connect a repository",
            "Assign a Discord destination",
            "Push to the watched branch",
          ]}
        />
      </Shell>
    );
  }

  // Loading the last page replaces Load older with "No older activity", which
  // would drop keyboard focus; it moves to the first row that was loaded.
  async function loadOlder() {
    const before = items.length;
    await deliveries.fetchNextPage();
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active && active !== document.body) return;
      listRef.current?.querySelectorAll<HTMLElement>("[data-row-toggle]")[before]?.focus();
    });
  }

  function toggle(id: string, open?: boolean) {
    setExpanded((prev) => {
      const next = new Set(prev);
      const shouldOpen = open ?? !next.has(id);
      if (shouldOpen) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function note(message: string) {
    setKeyNote(message);
    window.clearTimeout(keyNoteTimer.current);
    keyNoteTimer.current = window.setTimeout(() => setKeyNote(""), KEY_NOTE_MS);
  }

  function onListKey(event: KeyboardEvent<HTMLOListElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement;
    const id = target.dataset.rowToggle;
    if (!id) return;
    const rows = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-row-toggle]")];
    const index = rows.indexOf(target);
    if (event.key === "j" || event.key === "k") {
      event.preventDefault();
      rows[
        event.key === "j" ? Math.min(index + 1, rows.length - 1) : Math.max(index - 1, 0)
      ]?.focus();
    } else if (event.key === "Escape" && expanded.has(id)) {
      event.preventDefault();
      toggle(id, false);
    } else if (event.key === "c") {
      event.preventDefault();
      const sha = items.find((d) => d.deliveryId === id)?.summary.headShortSha;
      if (!sha) {
        note("This event has no commit SHA to copy");
        return;
      }
      void copyText(sha).then((ok) =>
        note(ok ? `Copied ${sha}` : "Copying isn’t allowed in this browser"),
      );
    }
  }

  return (
    <Shell>
      {header}
      <div
        aria-hidden="true"
        className="hidden gap-4 border-b border-ink py-2 md:grid md:grid-cols-[96px_80px_190px_1fr_130px]"
      >
        <span className="label md:col-span-2">Time / ID</span>
        <span className="label">Repository</span>
        <span className="label">Event</span>
        <span className="label">Status</span>
      </div>
      <ol
        ref={listRef}
        aria-label="Deliveries"
        onKeyDown={onListKey}
        className="border-t border-ink md:border-t-0"
      >
        {items.map((d) => (
          <DeliveryRow
            key={d.deliveryId}
            delivery={d}
            now={now}
            open={expanded.has(d.deliveryId)}
            freshIndex={fresh.indexOf(d.deliveryId)}
            onToggle={() => toggle(d.deliveryId)}
          />
        ))}
      </ol>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-[13px]">
        <span className="text-mu">{items.length} shown</span>
        {deliveries.hasNextPage ? (
          <Button
            variant="text"
            className="tap-target"
            onClick={() => void loadOlder()}
            pending={deliveries.isFetchingNextPage}
          >
            Load older →
          </Button>
        ) : (
          <span className="text-mu">No older activity</span>
        )}
      </div>
      {deliveries.isFetchNextPageError ? (
        <div className="mt-3">
          <ErrorLine error={deliveries.error} onRetry={() => void deliveries.fetchNextPage()} />
        </div>
      ) : null}
      <p className="mt-6 hidden text-[12px] text-mu md:block">
        On a row: <kbd>j</kbd> <kbd>k</kbd> move · <kbd>Enter</kbd> expand · <kbd>c</kbd> copy
        commit SHA · <kbd>Esc</kbd> collapse
        <span role="status" className="ml-3 text-ink">
          {keyNote}
        </span>
      </p>
    </Shell>
  );
}

function DeliveryRow({
  delivery,
  now,
  open,
  freshIndex,
  onToggle,
}: {
  delivery: DeliveryDto;
  now: number;
  open: boolean;
  /** Position among rows a refresh just returned, or -1. */
  freshIndex: number;
  onToggle: () => void;
}) {
  const status = deliveryStatus(delivery.status);
  const detailsId = `delivery-${delivery.deliveryId}`;
  const fields = detailFields(delivery);
  const failedCause =
    delivery.status === "failed" ? delivery.errorMessage?.split("\n")[0]?.trim() : undefined;
  return (
    <li
      className={`border-b border-ru ${freshIndex >= 0 ? "ink-in" : ""}`}
      style={freshIndex >= 0 ? ({ "--i": freshIndex } as CSSProperties) : undefined}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={detailsId}
        data-row-toggle={delivery.deliveryId}
        data-expanded={open || undefined}
        className={[
          "row-bar grid w-full grid-cols-[auto_1fr_auto] gap-x-2 gap-y-1 py-2.75 text-left active:bg-sf",
          "[grid-template-areas:'event_event_time'_'id_repo_repo'_'status_status_status']",
          "md:grid-cols-[96px_80px_190px_1fr_130px] md:gap-x-4",
          "md:[grid-template-areas:'time_id_repo_event_status']",
        ].join(" ")}
      >
        <time
          dateTime={delivery.receivedAt}
          title={formatUtc(delivery.receivedAt)}
          className="text-right font-mono text-[12px] text-mu [grid-area:time] md:text-left"
        >
          {formatRelative(delivery.receivedAt, now)}
        </time>
        <span className="font-mono text-[12px] text-mu [grid-area:id]">
          {delivery.deliveryId.slice(0, SHORT_ID)}
        </span>
        <span className="truncate font-mono text-[12px] text-mu [grid-area:repo] before:content-['·_'] md:text-ink md:before:content-none">
          {delivery.summary.repoFullName}
        </span>
        <span className="min-w-0 font-mono text-[12px] [grid-area:event]">
          {describeEvent(delivery.summary)}
          {/* From md up a failed row carries its cause, so failures can be
              scanned without opening each one. The text is the stored,
              already-masked error; the detail shows it in full. */}
          {failedCause ? (
            <span className="hidden truncate font-sans text-er md:block">{failedCause}</span>
          ) : null}
        </span>
        <span className="[grid-area:status]">
          <StatusMark {...status} />
        </span>
      </button>
      <div id={detailsId} className="expand" data-open={open || undefined} inert={!open}>
        <div>
          <dl
            className={`mb-3 grid grid-cols-[110px_1fr] gap-x-4 gap-y-1.5 border-l-3 bg-sf px-4 py-3 text-[13px] ${
              delivery.status === "failed" ? "border-l-er" : "border-l-ac"
            }`}
          >
            {fields.map((field, i) => (
              <Detail key={field.label} index={i} {...field} />
            ))}
          </dl>
        </div>
      </div>
    </li>
  );
}

interface DetailField {
  label: string;
  value: string;
  mono?: boolean;
  error?: boolean;
  /** Accessible name for a copy action; only for non-secret identifiers. */
  copy?: string;
}

function detailFields(d: DeliveryDto): DetailField[] {
  const s = d.summary;
  const fields: DetailField[] = [
    { label: "Delivery ID", value: d.deliveryId, mono: true, copy: "Copy delivery ID" },
    { label: "Event", value: s.eventType, mono: true },
  ];
  if (s.branch) fields.push({ label: "Branch", value: s.branch, mono: true });
  if (s.headShortSha)
    fields.push({
      label: "Head commit",
      value: s.headShortSha,
      mono: true,
      copy: "Copy commit SHA",
    });
  if (s.commitCount !== undefined) fields.push({ label: "Commits", value: String(s.commitCount) });
  if (s.prNumber !== undefined)
    fields.push({ label: "Pull request", value: `#${s.prNumber}`, mono: true });
  if (s.action) fields.push({ label: "Action", value: s.action, mono: true });
  fields.push({ label: "Received", value: formatTime(d.receivedAt), mono: true });
  if (d.processedAt)
    fields.push({ label: "Processed", value: formatTime(d.processedAt), mono: true });
  if (d.errorMessage) fields.push({ label: "Error", value: d.errorMessage, error: true });
  return fields;
}

function Detail({ label, value, mono, error, copy, index }: DetailField & { index: number }) {
  const step = { "--i": index } as CSSProperties;
  return (
    <>
      <dt className="settle label self-center" style={step}>
        {label}
      </dt>
      <dd
        className={`settle flex flex-wrap items-center gap-x-3 break-all ${mono ? "font-mono text-[12px]" : ""} ${
          error ? "text-er" : ""
        }`}
        style={step}
      >
        <span>{value}</span>
        {copy ? <CopyButton value={value} label={copy} /> : null}
      </dd>
    </>
  );
}

/**
 * One clockwise turn of the Refresh icon as press feedback. It runs once per
 * accepted click, never as a spinner for the request; nothing under reduced
 * motion.
 */
function turnOnce(icon: SVGSVGElement | null) {
  if (!icon || prefersReducedMotion() || typeof icon.animate !== "function") return;
  icon.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], {
    duration: duration.count,
    easing: ease.out,
  });
}
