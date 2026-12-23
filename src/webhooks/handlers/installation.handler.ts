/**
 * Installation event handler. GitHub sends these events to every GitHub App,
 * without a subscription.
 *
 * Only a removal changes anything. A suspended installation needs no handling:
 * GitHub sends no repository events for it until it is unsuspended. Recording
 * it would add a risk instead, because events can arrive late and out of order,
 * and an old "suspend" could then block a working installation.
 */

import { GitHubInstallationPayload } from "../../types/github.types";
import { markInstallationDeleted } from "../../db/operations/installation.ops";
import { markDeliveryIgnored, markDeliveryProcessed } from "../../db/operations/delivery.ops";
import { logger } from "../../utils/logger";

export async function handleInstallationEvent(
  payload: GitHubInstallationPayload,
  deliveryId: string,
): Promise<void> {
  if (payload.action !== "deleted") {
    await markDeliveryIgnored(deliveryId, "event_not_supported");
    return;
  }

  const installationId = String(payload.installation.id);
  const workspaceId = await markInstallationDeleted(installationId);
  await markDeliveryProcessed(deliveryId);
  logger.info("GitHub App removed from an account", { installationId, workspaceId });
}
