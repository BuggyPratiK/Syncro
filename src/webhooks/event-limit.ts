/**
 * Limits how many events per minute one workspace may have processed.
 *
 * All workspaces share a small number of parallel runs, and a run can spend
 * seconds waiting for GitHub or Discord. Without a limit, one busy repository
 * could take them all and hold up everyone else's notifications.
 *
 * An event above the limit is not lost: it fails, and the recovery job has
 * GitHub send it again later.
 */

import { WORKSPACE_EVENT_LIMIT } from "../contracts/constants";
import { tenantKeys } from "../db/table";
import { countInWindow, windowOf } from "../ratelimit/rate-limit";

export class EventLimitError extends Error {
  constructor() {
    super(`More than ${WORKSPACE_EVENT_LIMIT} events in one minute; this one is tried again later`);
    this.name = "EventLimitError";
  }
}

/**
 * Counts one event that is about to be sent.
 *
 * @throws {EventLimitError} if the workspace has used up this minute's events.
 */
export async function consumeEventLimit(workspaceId: string, nowMs: number = Date.now()): Promise<void> {
  const { window } = windowOf(nowMs);
  const key = tenantKeys.workspaceEvents(workspaceId, window);
  if (!(await countInWindow(key, "events", window, WORKSPACE_EVENT_LIMIT))) throw new EventLimitError();
}
