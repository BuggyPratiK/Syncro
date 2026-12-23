/**
 * Asks GitHub to send failed webhook deliveries again. GitHub never does so by
 * itself, so without this an event is lost whenever Syncro, AWS or Discord was
 * unavailable for a moment.
 *
 * GitHub's own delivery list is the only record used: it also contains the
 * deliveries that never reached the webhook handler (refused by API Gateway,
 * timed out, or killed half-way). All attempts of one delivery share a `guid`,
 * which the handler also uses to recognise duplicates, so asking once too often
 * cannot post a message twice.
 *
 * The wait grows with every attempt, and a delivery is given up after the last
 * one or once its first attempt is older than the window.
 */

import { z } from "zod";
import type { Deadline } from "../utils/deadline";
import { logger } from "../utils/logger";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export const REDELIVERY = {
  /**
   * Wait after the 1st, 2nd, ... attempt before asking for the next. The first
   * must be longer than the handler's lease on a delivery that was interrupted.
   * All together they must fit in the window.
   */
  retryDelaysMs: [5 * MINUTE_MS, 30 * MINUTE_MS, 2 * HOUR_MS, 6 * HOUR_MS, 12 * HOUR_MS],
  /** How far back to look. */
  windowMs: 24 * HOUR_MS,
  /** Requests per run. */
  maxPerRun: 50,
  /**
   * Pause between requests. Redeliveries share the webhook API's rate limit
   * with live events and must leave most of it free.
   */
  pauseMs: 1000,
  pageSize: 100,
  maxPages: 30,
  requestTimeoutMs: 10_000,
} as const;

/** Time needed to finish one more request and end the run cleanly. */
const RUN_RESERVE_MS = REDELIVERY.requestTimeoutMs + 5_000;

const deliverySchema = z.object({
  /** Kept as text: a 64-bit ID does not always fit in a JavaScript number. */
  id: z.string().regex(/^\d{1,20}$/),
  guid: z.string().min(1),
  delivered_at: z.iso.datetime({ offset: true }).transform((value) => Date.parse(value)),
  redelivery: z.boolean(),
  status_code: z.number().nullable(),
  installation_id: z.number().nullish(),
});
export type HookDelivery = z.output<typeof deliverySchema>;

/** The part of the GitHub App client used here (`app.octokit.request`). */
export type AppRequest = (
  route: string,
  options: Record<string, unknown>,
) => Promise<{ data: unknown; headers: { link?: string } }>;

export interface RedeliveryOptions {
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  deadline?: Deadline;
}

export interface RedeliveryResult {
  /** Failed deliveries that were due for another attempt. */
  due: number;
  requested: number;
  rejected: number;
}

/** Parses the delivery list, reading `id` from the source text to keep every digit. */
function parseDeliveries(text: string): HookDelivery[] {
  const parse = JSON.parse as (
    text: string,
    reviver: (key: string, value: unknown, context: { source?: string }) => unknown,
  ) => unknown;
  return z
    .array(deliverySchema)
    .parse(parse(text, (key, value, { source }) => (key === "id" && typeof value === "number" ? source : value)));
}

function nextCursor(link: string | undefined): string | undefined {
  const url = link?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
  return url ? (new URL(url).searchParams.get("cursor") ?? undefined) : undefined;
}

const outOfTime = (deadline: Deadline | undefined) =>
  deadline !== undefined && deadline.remainingMs() < RUN_RESERVE_MS;

/**
 * All deliveries since `since`, newest first. The list is read unfiltered:
 * GitHub's `failure` filter covers only status 400-599, which would hide
 * deliveries that got no answer at all.
 */
async function listDeliveries(request: AppRequest, since: number, deadline?: Deadline): Promise<HookDelivery[]> {
  const found: HookDelivery[] = [];
  let cursor: string | undefined;

  for (let page = 0; page < REDELIVERY.maxPages && !outOfTime(deadline); page++) {
    const response = await request("GET /app/hook/deliveries", {
      per_page: REDELIVERY.pageSize,
      ...(cursor ? { cursor } : {}),
      request: {
        signal: AbortSignal.timeout(REDELIVERY.requestTimeoutMs),
        parseSuccessResponseBody: false,
      },
    });
    const deliveries = parseDeliveries(await new Response(response.data as ReadableStream).text());
    found.push(...deliveries.filter((d) => d.delivered_at >= since));

    cursor = nextCursor(response.headers.link);
    const last = deliveries.at(-1);
    if (!cursor || !last || last.delivered_at < since) return found;
  }

  logger.warn("Not all recent webhook deliveries were read; the oldest are skipped", { read: found.length });
  return found;
}

const succeeded = (d: HookDelivery) => d.status_code !== null && d.status_code >= 200 && d.status_code < 400;

/**
 * One delivery of each installation, then a second of each, and so on, keeping
 * the order within an installation. All customers share one run, and a single
 * busy one can have more failures than many runs can ask for.
 */
function takeTurns(deliveries: HookDelivery[]): HookDelivery[] {
  const counts = new Map<HookDelivery["installation_id"], number>();
  return deliveries
    .map((delivery) => {
      const turn = counts.get(delivery.installation_id) ?? 0;
      counts.set(delivery.installation_id, turn + 1);
      return { delivery, turn };
    })
    .sort((a, b) => a.turn - b.turn)
    .map(({ delivery }) => delivery);
}

/**
 * The deliveries to ask for now. Installations take turns; within each, those
 * with the fewest attempts come first, then the oldest.
 */
export function selectDue(deliveries: HookDelivery[], now: number): HookDelivery[] {
  const byGuid = new Map<string, HookDelivery[]>();
  for (const delivery of deliveries) {
    const attempts = byGuid.get(delivery.guid);
    if (attempts) attempts.push(delivery);
    else byGuid.set(delivery.guid, [delivery]);
  }

  const due = [...byGuid.values()]
    .map((attempts) => ({
      attempts,
      latest: attempts.reduce((a, b) => (b.delivered_at > a.delivered_at ? b : a)),
    }))
    .filter(({ attempts, latest }) => {
      if (attempts.some(succeeded)) return false;
      // Without the first attempt the count is incomplete, and a delivery could be retried forever.
      if (attempts.every((d) => d.redelivery)) return false;
      const delay = REDELIVERY.retryDelaysMs.at(attempts.length - 1);
      return attempts.length <= REDELIVERY.retryDelaysMs.length && delay !== undefined && now - latest.delivered_at >= delay;
    })
    .sort((a, b) => a.attempts.length - b.attempts.length || a.latest.delivered_at - b.latest.delivered_at)
    .map(({ latest }) => latest);
  return takeTurns(due);
}

/**
 * One recovery run. Throws if the list cannot be read, if GitHub limits our
 * requests, or if every request is refused; the next run starts afresh.
 */
export async function redeliverFailedWebhooks(
  request: AppRequest,
  { now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), deadline }: RedeliveryOptions = {},
): Promise<RedeliveryResult> {
  const startedAt = now();
  const due = selectDue(await listDeliveries(request, startedAt - REDELIVERY.windowMs, deadline), startedAt);

  let requested = 0;
  let rejected = 0;
  for (const delivery of due.slice(0, REDELIVERY.maxPerRun)) {
    if (outOfTime(deadline)) break;
    if (requested + rejected > 0) await sleep(REDELIVERY.pauseMs);
    try {
      await request("POST /app/hook/deliveries/{delivery_id}/attempts", {
        delivery_id: delivery.id,
        request: { signal: AbortSignal.timeout(REDELIVERY.requestTimeoutMs) },
      });
      requested++;
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (status === 401 || status === 403 || status === 429) throw error;
      // One delivery that GitHub refuses must not hold up the others.
      rejected++;
      logger.warn("GitHub refused a redelivery", {
        deliveryId: delivery.guid,
        status,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (rejected > 0 && requested === 0) throw new Error("GitHub refused every redelivery request");
  return { due: due.length, requested, rejected };
}
