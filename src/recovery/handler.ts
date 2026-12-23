/**
 * Scheduled recovery Lambda. It is separate from the webhook handler so that it
 * can take minutes, and so that a problem here never affects live events.
 *
 * Errors are thrown, not swallowed: they show up in the function's error count,
 * which an alarm watches. The next scheduled run is the retry.
 */

import { App } from "@octokit/app";
import type { Context } from "aws-lambda";
import { getRecoveryEnv } from "../config/env";
import { readGithubAppPrivateKey } from "../config/secrets";
import { deadlineFromContext } from "../utils/deadline";
import { logger } from "../utils/logger";
import { redeliverFailedWebhooks, type AppRequest } from "./redeliver";

export async function handler(_event: unknown, context: Context): Promise<void> {
  const env = getRecoveryEnv();
  const privateKey = await readGithubAppPrivateKey(env.GITHUB_APP_PRIVATE_KEY_PARAM);
  const app = new App({ appId: env.GITHUB_APP_ID, privateKey });

  const result = await redeliverFailedWebhooks(app.octokit.request as unknown as AppRequest, {
    deadline: deadlineFromContext(context),
  });
  logger.info("Webhook recovery finished", { ...result });
}
