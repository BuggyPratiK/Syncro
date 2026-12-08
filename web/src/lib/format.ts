import type { DeliveryDto } from "@contracts";

const dateTime = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** Local, compact timestamp; falls back to the raw value if it does not parse. */
export function formatTime(iso: string | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateTime.format(date);
}

/** One-line event description built only from stored summary fields. */
export function describeEvent(summary: DeliveryDto["summary"]): string {
  if (summary.eventType === "push") {
    const parts = ["push"];
    if (summary.branch) parts.push(summary.branch);
    if (summary.headShortSha) parts.push(summary.headShortSha);
    if (summary.commitCount !== undefined) {
      parts.push(`${summary.commitCount} commit${summary.commitCount === 1 ? "" : "s"}`);
    }
    return parts.join(" ");
  }
  if (summary.eventType === "pull_request") {
    const parts = ["pull_request"];
    if (summary.prNumber !== undefined) parts.push(`#${summary.prNumber}`);
    if (summary.action) parts.push(summary.action);
    return parts.join(" ");
  }
  return summary.eventType;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

const dayMonth = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
const dayMonthYear = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const utcFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** Full UTC timestamp for tooltips, for example "6 Dec 2026, 19:33:12 UTC". */
export function formatUtc(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : `${utcFormat.format(date)} UTC`;
}

/**
 * Row time: "just now", "12 min ago", "5 h ago", or the local date once the
 * item is a day old (with the year when it isn't this year). The time of day
 * stays in the tooltip and the expanded row, so the narrow time column never
 * wraps. `now` comes from the shared minute ticker, so every row on screen
 * agrees and updates together.
 */
export function formatRelative(iso: string, now: number): string {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return iso;
  const age = now - time;
  if (age < MINUTE) return "just now";
  if (age < 60 * MINUTE) return `${Math.floor(age / MINUTE)} min ago`;
  if (age < DAY) return `${Math.floor(age / (60 * MINUTE))} h ago`;
  const date = new Date(time);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return (sameYear ? dayMonth : dayMonthYear).format(date);
}
