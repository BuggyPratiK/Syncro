/**
 * Scheduled Lambda that recovers failed webhooks. It is separate from the webhook handler so that it
 * can take minutes, and so that a problem here never affects live events.
 *
 * Errors are thrown, not swallowed: they show up in the function's error count,
 * which an alarm watches. The next scheduled run is the retry.
 */

import type { Context } from "aws-lambda";
import { deadlineFromContext } from "../utils/deadline";
import { logger } from "../utils/logger";
import { createApp } from "./app";
import { redeliverFailedWebhooks, type AppRequest } from "./redeliver";

export async function handler(_event: unknown, context: Context): Promise<void> {
  const app = await createApp();
  const result = await redeliverFailedWebhooks(app.octokit.request as unknown as AppRequest, {
    deadline: deadlineFromContext(context),
  });
  logger.info("Webhook recovery finished", { ...result });
}
