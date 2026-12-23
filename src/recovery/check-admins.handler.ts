/** Scheduled Lambda for the daily check of organization administrators. */

import type { Context } from "aws-lambda";
import { createInstallationClient } from "../github/installation-client";
import { deadlineFromContext } from "../utils/deadline";
import { logger } from "../utils/logger";
import { createApp } from "./app";
import { checkInstallationAdmins, type GitHubRequest } from "./check-admins";

export async function handler(_event: unknown, context: Context): Promise<void> {
  const app = await createApp();
  const result = await checkInstallationAdmins(
    {
      asApp: app.octokit.request as unknown as GitHubRequest,
      asInstallation: async (installationId) =>
        (await createInstallationClient(app, installationId)).request as unknown as GitHubRequest,
    },
    deadlineFromContext(context),
  );
  logger.info("Installation admin check finished", { ...result });
}
