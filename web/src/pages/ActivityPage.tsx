/**
 * Activity: the workspace's GitHub events, newest first, with cursor paging.
 * Ignored events are not listed by the API. A row says what happened in plain
 * words; opening it adds the exact times, the delivery ID and a link to GitHub.
 *
 * There is no realtime channel. Refresh re-reads the loaded pages; only rows
 * that the refresh actually returned for the first time get the Ink-in
 * highlight, and the "Updated" line reports what changed.
 */

import { HISTORY_RETENTION_DAYS, type DeliveryDto } from "@contracts";
import { Fragment, useCallback, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useDeliveries } from "../api/queries";
import { Button } from "../components/Button";
import { CopyButton } from "../components/CopyButton";
import { ArrowClockwiseIcon, GitCommitIcon, GitPullRequestIcon } from "../components/icons";
import { ActivitySkeleton, DeliveryListHead, ReservedAction } from "../components/loading";
import { Shell } from "../components/Shell";
import { StatusMark } from "../components/StatusMark";
import { EmptyState, ErrorLine, PageHeader, SuccessLine } from "../components/ui";
import { DELIVERY_DETAIL_INSET, DELIVERY_ROW } from "../lib/delivery-grid";
import {
  describeEvent,
  eventLink,
  eventReference,
  formatExactTime,
  formatRelative,
  formatUtc,
} from "../lib/format";
import { turnOnce } from "../lib/motion";
import { deliveryStatus } from "../lib/status";
import { useLoading } from "../lib/use-loading";
import { useNow } from "../lib/use-now";
import { useWorkspace } from "../workspace/workspace-context";

export function ActivityIntro() {
  return (
    <>
      <p className="mt-2 text-[13px] text-mu">
        Pushes and pull requests from your repositories, newest first. Kept for{" "}
        {HISTORY_RETENTION_DAYS} days.
      </p>
      {/* Phones have no room beside Refresh: the "Updated" line's slot. */}
      <div aria-hidden="true" className="h-7 sm:hidden" />
    </>
  );
}

export function ActivityPage() {
  const { workspaceId } = useWorkspace();
  const deliveries = useDeliveries(workspaceId);
  const { loading, arriving } = useLoading(deliveries.isPending);
  const now = useNow();
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [updated, setUpdated] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<Error | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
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
        ) : deliveries.isPending ? (
          <ReservedAction label="Refresh" />
        ) : null
      }
    >
      <ActivityIntro />
      {refreshError ? (
        <div className="mt-3">
          <ErrorLine error={refreshError} onRetry={() => void refresh()} />
        </div>
      ) : null}
    </PageHeader>
  );

  if (loading || deliveries.isPending) {
    return (
      <Shell>
        {header}
        <ActivitySkeleton />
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

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  return (
    <Shell>
      {header}
      <DeliveryListHead />
      <ol
        ref={listRef}
        aria-label="Events"
        className={`border-t border-ink md:border-t-0 ${arriving ? "arrive" : ""}`}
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
  const { summary } = delivery;
  const failed = delivery.status === "failed";
  const { what, amount } = describeEvent(summary);
  const EventIcon = summary.eventType === "pull_request" ? GitPullRequestIcon : GitCommitIcon;
  const detailsId = `delivery-${delivery.deliveryId}`;
  // The stored, already-masked reason matters more than the title when nothing was sent.
  const note = failed ? delivery.errorMessage?.trim() : summary.title;
  // A closed row keeps to one line per text; opening it shows each in full.
  const fit = open ? "wrap-anywhere" : "truncate";
  return (
    <li
      data-expanded={open || undefined}
      className={`row-bar border-b border-l-3 border-b-ru border-l-transparent ${open ? "bg-sf" : ""} ${
        freshIndex >= 0 ? "ink-in" : ""
      }`}
      style={freshIndex >= 0 ? ({ "--i": freshIndex } as CSSProperties) : undefined}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={detailsId}
        data-row-toggle={delivery.deliveryId}
        // The focus ring stays inside the row, clear of the bar and the rules.
        className={`-outline-offset-2 active:bg-sf ${DELIVERY_ROW}`}
      >
        <time
          dateTime={delivery.receivedAt}
          title={formatUtc(delivery.receivedAt)}
          className="justify-self-end whitespace-nowrap text-[13px] text-mu [grid-area:time] md:justify-self-start"
        >
          {formatRelative(delivery.receivedAt, now)}
        </time>
        <span className="flex min-w-0 items-baseline gap-2 [grid-area:event]">
          <EventIcon size={16} className="mt-0.75 shrink-0 self-start text-mu" />
          <span className="min-w-0 flex-1">
            {what}
            {amount ? <span className="text-mu"> · {amount}</span> : null}
            {note ? (
              <span
                className={`block text-[13px] ${failed ? "text-er" : "text-mu"} ${
                  open ? "whitespace-pre-line" : ""
                } ${fit}`}
              >
                {open ? note : note.split("\n")[0]}
              </span>
            ) : null}
          </span>
        </span>
        <span className={`font-mono text-[12px] [grid-area:repo] ${fit}`}>
          {summary.repoFullName}
        </span>
        <span className="hidden font-mono text-[12px] [grid-area:ref] md:block">
          {eventReference(summary)}
        </span>
        <span className={`hidden font-mono text-[12px] [grid-area:branch] xl:block ${fit}`}>
          {summary.branch}
        </span>
        <span className="justify-self-end [grid-area:status] md:justify-self-start">
          <StatusMark {...deliveryStatus(delivery.status)} />
        </span>
      </button>
      <div id={detailsId} className="expand" data-open={open || undefined} inert={!open}>
        <div>
          <DeliveryDetails delivery={delivery} />
        </div>
      </div>
    </li>
  );
}

/** What the row itself has no room for. */
function DeliveryDetails({ delivery }: { delivery: DeliveryDto }) {
  const { summary } = delivery;
  const failed = delivery.status === "failed";
  const link = eventLink(summary);
  const fields: { label: string; value: ReactNode; className?: string }[] = [
    { label: "Received", value: <ExactTime iso={delivery.receivedAt} /> },
  ];
  if (delivery.processedAt) {
    fields.push({
      label: failed ? "Last tried" : "Sent",
      value: <ExactTime iso={delivery.processedAt} />,
    });
  }
  // A failed row shows the reason where others show the title.
  if (failed && summary.title) fields.push({ label: "Title", value: summary.title });
  if (summary.branch) {
    fields.push({
      label: "Branch",
      value: <span className="font-mono text-[12px]">{summary.branch}</span>,
      className: "xl:hidden",
    });
  }
  fields.push({
    label: "Delivery ID",
    value: (
      <>
        <span className="mr-2.5 font-mono text-[12px]">{delivery.deliveryId}</span>
        <CopyButton value={delivery.deliveryId} label="Copy delivery ID" />
        <span className="block text-mu">Include this ID if you ask for help.</span>
      </>
    ),
  });
  return (
    <div className={`pb-1 pt-1.5 text-[13px] sm:pb-4 ${DELIVERY_DETAIL_INSET}`}>
      <dl className="grid grid-cols-[88px_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1.5 sm:grid-cols-[110px_minmax(0,1fr)]">
        {fields.map(({ label, value, className = "" }, i) => {
          const step = { "--i": i } as CSSProperties;
          return (
            <Fragment key={label}>
              <dt className={`settle label ${className}`} style={step}>
                {label}
              </dt>
              <dd className={`settle wrap-anywhere ${className}`} style={step}>
                {value}
              </dd>
            </Fragment>
          );
        })}
      </dl>
      {link ? (
        <a
          href={link.href}
          target="_blank"
          rel="noreferrer"
          className="settle text-action tap-target sm:mt-3"
          style={{ "--i": fields.length } as CSSProperties}
        >
          <span>
            {link.label} on GitHub <span aria-hidden="true">↗</span>
            <span className="sr-only">(opens in a new tab)</span>
          </span>
        </a>
      ) : null}
    </div>
  );
}

function ExactTime({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} title={formatUtc(iso)}>
      {formatExactTime(iso)}
    </time>
  );
}
