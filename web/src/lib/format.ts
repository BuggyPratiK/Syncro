import type { DeliveryDto } from "@contracts";

const dateTime = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const dateTimeSeconds = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
});

/** Local, compact timestamp; falls back to the raw value if it does not parse. */
export function formatTime(iso: string | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateTime.format(date);
}

/** Local time to the second, to compare when an event came in and went out. */
export function formatExactTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateTimeSeconds.format(date);
}

type Summary = DeliveryDto["summary"];

/**
 * What happened, in words: "Push" with its number of commits, or "Pull request
 * merged". Pull requests recorded before `merged` was stored read "closed".
 */
export function describeEvent(summary: Summary): { what: string; amount?: string } {
  if (summary.eventType === "push") {
    return {
      what: "Push",
      ...(summary.commitCount !== undefined ? { amount: plural(summary.commitCount, "commit") } : {}),
    };
  }
  if (summary.eventType === "pull_request") {
    const action = summary.action === "closed" && summary.merged ? "merged" : summary.action;
    return { what: action ? `Pull request ${action}` : "Pull request" };
  }
  return { what: summary.eventType };
}

/** What GitHub calls the thing the event is about: "a81f23c" or "#42". */
export function eventReference(summary: Summary): string | undefined {
  return summary.prNumber !== undefined ? `#${summary.prNumber}` : summary.headShortSha;
}

const FULL_NAME = /^[\w.-]+\/[\w.-]+$/;

/** The commit or pull request on github.com, which also resolves a short commit ID. */
export function eventLink(summary: Summary): { label: string; href: string } | null {
  if (!FULL_NAME.test(summary.repoFullName)) return null;
  const repo = `https://github.com/${summary.repoFullName}`;
  if (summary.prNumber !== undefined) {
    return { label: `View pull request #${summary.prNumber}`, href: `${repo}/pull/${summary.prNumber}` };
  }
  if (!summary.headShortSha) return null;
  return {
    label: `View commit ${summary.headShortSha}`,
    href: `${repo}/commit/${encodeURIComponent(summary.headShortSha)}`,
  };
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
