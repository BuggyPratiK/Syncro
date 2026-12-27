/**
 * Loading placeholders. Each skeleton uses the same classes as the content it
 * stands for, so nothing moves when the data arrives.
 *
 * The motion is a relay: an accent square runs down the margin and each row
 * lights as it passes. Timing comes from use-loading.ts and the styles from the
 * "Relay skeleton" block in styles.css.
 */

import type { CSSProperties, ReactNode } from "react";
import { DELIVERY_COLUMNS, DELIVERY_ROW } from "../lib/delivery-grid";
import { staggerDelay } from "../lib/motion";
import { REPOSITORY_GRID } from "../lib/repository-list";
import { useWaitElapsed } from "../lib/use-loading";
import { PlainLayout } from "./PlainLayout";
import { Shell } from "./Shell";
import { PageHeader, SectionHeader } from "./ui";
import { SYNCRO_ROUTE } from "./Wordmark";

function Placeholder({
  children,
  rows = 1,
  className = "",
  note,
}: {
  children: ReactNode;
  /** Number of rows the relay passes. */
  rows?: number;
  className?: string;
  /** Visible status text; without it only screen readers hear "Loading…". */
  note?: ReactNode;
}) {
  const elapsed = useWaitElapsed();
  return (
    <div
      aria-busy="true"
      className={`loading-appear ${className}`}
      style={{ "--elapsed": `${Math.round(elapsed)}ms`, "--n": rows } as CSSProperties}
    >
      {note ?? (
        <p role="status" className="sr-only">
          Loading…
        </p>
      )}
      {children}
    </div>
  );
}

/** One placeholder word. It is a line of text high, whatever the font around it. */
function Ink({ w }: { w: number }) {
  return (
    <span className="skeleton-ink" style={{ width: w }}>
      {"\u00a0"}
    </span>
  );
}

/**
 * The relay's margin line. It sits in the first row and spans all of them, or
 * with `block` runs beside the one block it is placed in.
 */
function Track({ block = false }: { block?: boolean }) {
  return (
    <span className="skeleton-track" style={block ? ({ "--n": 1 } as CSSProperties) : undefined}>
      <i />
    </span>
  );
}

function rowStyle(i: number): CSSProperties {
  return { "--i": i, "--row-delay": `${staggerDelay(i)}ms` } as CSSProperties;
}

/** Keeps the room a header sentence will take, at any width it may wrap to. */
export function ReservedLine({ children }: { children: ReactNode }) {
  return (
    <p className="invisible mt-2 text-[13px]" aria-hidden="true">
      {children}
    </p>
  );
}

/**
 * Keeps the room of a header button that can't be offered yet. On phones the
 * button sits on its own line, so its arrival would push the list down.
 */
export function ReservedAction({ label }: { label: string }) {
  return (
    <span className="btn-primary invisible inline-flex items-center gap-2" aria-hidden="true">
      <span className="size-4" />
      {label}
    </span>
  );
}

/**
 * App start, sign-in and sign-out: a signal runs along the Syncro mark. `label`
 * tells screen readers what is being waited for. app.html holds a copy of the
 * mark, shown until the app's code has loaded.
 */
export function AppLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <Placeholder
      className="grid min-h-dvh place-items-center"
      note={
        <p role="status" className="sr-only">
          {label}
        </p>
      }
    >
      <svg width="56" height="56" viewBox="216 232 576 576" aria-hidden="true" focusable="false">
        <path d={SYNCRO_ROUTE} fill="none" stroke="var(--ru)" strokeWidth="45" />
        <path
          className="route-signal"
          d={SYNCRO_ROUTE}
          pathLength={100}
          fill="none"
          stroke="var(--ac)"
          strokeWidth="45"
        />
        <rect
          x="238.5"
          y="651.5"
          width="134"
          height="134"
          fill="var(--bg)"
          stroke="var(--ink)"
          strokeWidth="45"
        />
        <rect className="route-end" x="645" y="232" width="147" height="147" fill="var(--ac)" />
      </svg>
    </Placeholder>
  );
}

/** Return from GitHub: names the one thing being waited for. */
export function GitHubCheck() {
  return (
    <Placeholder
      note={
        <p role="status" className="text-mu">
          Checking your GitHub connection…
        </p>
      }
    >
      <div className="mt-4 flex items-center gap-2.5 text-[13px]" aria-hidden="true">
        <span>GitHub</span>
        <span className="wire">
          <i />
        </span>
        <span>Syncro</span>
      </div>
    </Placeholder>
  );
}

export function RepoTableHead() {
  // Shares of the free width, so the columns stay put when the data replaces
  // its placeholder.
  return (
    <thead>
      <tr className="border-b border-ink">
        {/* In line with the names below: 12px padding plus the inner half of
            the bar's collapsed 3px border. */}
        <th className="label py-2 pl-3.25 font-normal md:w-[36%]">Repository</th>
        <th className="label hidden py-2 font-normal sm:table-cell md:w-[16%]">Status</th>
        <th className="label hidden py-2 font-normal xl:table-cell xl:w-[14%]">Branch</th>
        <th className="label hidden py-2 font-normal md:table-cell">Destination</th>
        <th className="py-2 pr-3">
          <span className="sr-only">Actions</span>
        </th>
      </tr>
    </thead>
  );
}

const REPO_ROWS = [
  [150, 96],
  [118, 74],
  [172, 96],
  [134, 110],
  [104, 74],
] as const;

export function RepositoriesSkeleton() {
  return (
    <Placeholder rows={REPO_ROWS.length}>
      <table className="w-full border-collapse text-left" aria-hidden="true">
        <RepoTableHead />
        <tbody>
          {REPO_ROWS.map(([name, destination], i) => (
            <tr
              key={i}
              className="skeleton-row border-b border-transparent align-baseline"
              style={rowStyle(i)}
            >
              <td className="relative border-l-3 border-l-transparent py-2.75 pl-3 pr-3">
                {i === 0 ? <Track /> : null}
                <span className="block font-mono text-[12px]">
                  <Ink w={name} />
                </span>
                <span className="mt-1 block sm:hidden">
                  <StatusInk />
                </span>
              </td>
              <td className="hidden py-2.75 pr-3 sm:table-cell">
                <StatusInk />
              </td>
              <td className="hidden py-2.75 pr-3 font-mono text-[12px] xl:table-cell">
                <Ink w={38} />
              </td>
              <td className="hidden py-2.75 pr-3 md:table-cell">
                <Ink w={destination} />
              </td>
              <td className="py-2.75 pr-3 text-right">
                <span className="inline-flex min-h-6 items-center">
                  <Ink w={26} />
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Placeholder>
  );
}

function StatusInk({ w = 66 }: { w?: number }) {
  return (
    <span className="inline-flex items-center text-[12.5px]">
      <Ink w={w} />
    </span>
  );
}

export function DeliveryListHead() {
  return (
    // In line with the rows, whose first 3px are the bar.
    <div
      aria-hidden="true"
      className={`hidden border-b border-ink py-2 pl-3.25 pr-3 md:grid ${DELIVERY_COLUMNS}`}
    >
      <span className="label">Time</span>
      <span className="label">Event</span>
      <span className="label">Repository</span>
      <span className="label whitespace-nowrap">Commit / PR</span>
      <span className="label hidden xl:block">Branch</span>
      <span className="label">Status</span>
    </div>
  );
}

const DELIVERY_ROWS = [
  [128, 190, 118],
  [92, 150, 92],
  [136, 210, 136],
  [92, 164, 118],
  [128, 184, 104],
  [92, 150, 92],
  [136, 172, 128],
] as const;

export function ActivitySkeleton() {
  return (
    <Placeholder rows={DELIVERY_ROWS.length}>
      <DeliveryListHead />
      <div aria-hidden="true" className="border-t border-ink md:border-t-0">
        {DELIVERY_ROWS.map(([event, title, repo], i) => (
          <div
            key={i}
            className="skeleton-row border-b border-l-3 border-transparent"
            style={rowStyle(i)}
          >
            {i === 0 ? <Track /> : null}
            <div className={DELIVERY_ROW}>
              <span className="justify-self-end text-[13px] [grid-area:time] md:justify-self-start">
                <Ink w={60} />
              </span>
              <span className="min-w-0 pl-6 [grid-area:event]">
                <Ink w={event} />
                <span className="block text-[13px]">
                  <Ink w={title} />
                </span>
              </span>
              <span className="font-mono text-[12px] [grid-area:repo]">
                <Ink w={repo} />
              </span>
              <span className="hidden font-mono text-[12px] [grid-area:ref] md:block">
                <Ink w={50} />
              </span>
              <span className="hidden font-mono text-[12px] [grid-area:branch] xl:block">
                <Ink w={30} />
              </span>
              <span className="justify-self-end [grid-area:status] md:justify-self-start">
                <StatusInk w={46} />
              </span>
            </div>
          </div>
        ))}
      </div>
    </Placeholder>
  );
}

const DESTINATION_REPOS = [96, 74, 128, 104, 88, 118] as const;

export function DestinationsSkeleton() {
  return (
    <Placeholder rows={4}>
      <div className="relative border-t border-ink pt-4" aria-hidden="true">
        <Track block />
        <div
          className="flex flex-wrap items-baseline justify-between gap-x-7 gap-y-1"
          style={rowStyle(0)}
        >
          <p className="font-serif text-[22px] lg:text-[24px]">
            <Ink w={128} />
          </p>
          <p className="flex gap-x-5 text-[13px]">
            {[46, 72, 66].map((w) => (
              <span key={w} className="tap-target">
                <Ink w={w} />
              </span>
            ))}
          </p>
        </div>
        <p className="mt-1 text-[13px]" style={rowStyle(1)}>
          <Ink w={240} />
        </p>
        <div
          className="mt-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-ru pb-2 text-[13px]"
          style={rowStyle(2)}
        >
          <Ink w={170} />
          <span className="tap-target">
            <Ink w={120} />
          </span>
        </div>
        <div className={REPOSITORY_GRID} style={rowStyle(3)}>
          {DESTINATION_REPOS.map((w) => (
            <p key={w} className="border-b border-ru py-3.5 font-mono text-[12px] sm:py-1.75">
              <Ink w={w} />
            </p>
          ))}
        </div>
      </div>
    </Placeholder>
  );
}

const PICKER_ROWS = [150, 118, 172, 134];

/** A repository listing being checked against what is already registered. */
export function PickerListSkeleton() {
  return (
    <Placeholder rows={PICKER_ROWS.length}>
      <div aria-hidden="true">
        <SectionHeader>Repositories</SectionHeader>
        {PICKER_ROWS.map((w, i) => (
          <div
            key={i}
            className="skeleton-row border-b border-transparent py-2.75"
            style={rowStyle(i)}
          >
            {i === 0 ? <Track /> : null}
            <div className="flex min-h-7 items-center gap-3 font-mono text-[12px]">
              <Ink w={13} />
              <Ink w={w} />
            </div>
          </div>
        ))}
      </div>
    </Placeholder>
  );
}

/** A short paragraph and its action, for panels with no rows. */
export function PanelSkeleton() {
  return (
    <Placeholder>
      <div aria-hidden="true" style={rowStyle(0)}>
        <p>
          <Ink w={300} />
        </p>
        <p className="mt-6">
          <Ink w={150} />
        </p>
      </div>
    </Placeholder>
  );
}

const STEP_WIDTHS = [48, 100, 132, 164, 142];

/** Onboarding, in its own layout. `note` replaces the panel's placeholder text. */
export function OnboardingSkeleton({ note }: { note?: string }) {
  const progress = (
    <div className="flex flex-col gap-2 lg:flex-row-reverse lg:items-center lg:gap-4" aria-hidden="true">
      <p className="label invisible">Step 1 of 5 · Connect GitHub</p>
      <div className="flex h-1.25 items-end gap-1 lg:w-75">
        {STEP_WIDTHS.map((_, i) => (
          <span key={i} className="h-0.75 flex-1 bg-ru" />
        ))}
      </div>
    </div>
  );
  return (
    <PlainLayout aside={progress}>
      {note ? (
        <p role="status" className="sr-only">
          {note}
        </p>
      ) : null}
      <Placeholder rows={STEP_WIDTHS.length} note={note ? <></> : undefined}>
        <div className="flex flex-col gap-10 lg:flex-row lg:gap-16" aria-hidden="true">
          <div className="lg:w-82.5 lg:shrink-0">
            <p className="label mb-2">Setup path</p>
            {STEP_WIDTHS.map((w, i) => (
              <div
                key={i}
                className="skeleton-row flex items-center gap-3 border-b border-transparent py-2.75"
                style={rowStyle(i)}
              >
                {i === 0 ? <Track /> : null}
                <Ink w={12} />
                <span className="font-mono text-[12px]">
                  <Ink w={15} />
                </span>
                <Ink w={w} />
              </div>
            ))}
          </div>
          <div className="min-w-0 max-w-155 flex-1">
            {note ? (
              <p className="text-mu">{note}</p>
            ) : (
              <>
                <p className="font-serif text-[32px] leading-tight lg:text-[44px]" style={rowStyle(1)}>
                  <Ink w={190} />
                </p>
                <p className="mt-5" style={rowStyle(2)}>
                  <Ink w={320} />
                </p>
                <p className="mt-5" style={rowStyle(3)}>
                  <Ink w={150} />
                </p>
              </>
            )}
          </div>
        </div>
      </Placeholder>
    </PlainLayout>
  );
}

/** A signed-in screen while the workspace is still being read: frame, title, skeleton. */
export function ScreenLoading({
  title,
  actions,
  intro,
  children,
}: {
  title: string;
  actions: ReactNode;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Shell>
      <PageHeader title={title} actions={actions}>
        {intro}
      </PageHeader>
      {children}
    </Shell>
  );
}
