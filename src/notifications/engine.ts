/**
 * Notification Engine.
 * Dispatches notifications for a webhook delivery that has been resolved to a
 * workspace (see webhooks/resolve-target.ts).
 *
 * The only possible target is the repository's destination inside its own
 * workspace, and only while that destination can receive notifications
 * (active, with a stored secret reference). There is no fallback: no global
 * URL and no URL stored on any record. The webhook URL is read from SSM by the
 * destination-secret reader, under a name derived here from the repository's
 * workspace and destination; if it cannot be read, the notification is
 * recorded as failed and nothing is sent.
 *
 * A failure that may pass by itself (Discord or SSM busy or unreachable) is
 * thrown as `TemporaryDispatchError`, so that the delivery is recorded as
 * failed and can be processed again. After a permanent failure the reason is
 * returned instead: processing the same delivery again would fail the same way,
 * but the workspace must see in its history that nothing was sent. If the webhook
 * was deleted in Discord, the destination is also deactivated: Discord restricts
 * senders that keep calling deleted webhooks, and all workspaces share our
 * addresses.
 */

import { PushEventSummary, GitHubPullRequestPayload } from "../types/github.types";
import { NotificationPayload, NotificationResult } from "../types/notification.types";
import { DiscordProvider } from "./providers/discord.provider";
import {
  createNotificationRecord,
  markNotificationSent,
  markNotificationFailed,
} from "../db/operations/notification.ops";
import { deactivateDeletedWebhook, isDeliverableDestination } from "../db/operations/tenant-destination.ops";
import { getBaseEnv } from "../config/env";
import { deriveDestinationParamName } from "../secrets/param-names";
import {
  DestinationSecretError,
  createDestinationSecretReader,
} from "../secrets/destination-secrets";
import type { DestinationSecretReader } from "../contracts/data-ops";
import type { TenantDestinationItem } from "../types/tenant.types";
import type { WebhookTarget } from "../webhooks/resolve-target";
import { logger } from "../utils/logger";
import type { Deadline } from "../utils/deadline";

/** Nothing was sent, but processing the same delivery again later may work. */
export class TemporaryDispatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TemporaryDispatchError";
  }
}

/** Discord's error code for a webhook in a forum or media channel, which needs a thread name. */
const FORUM_CHANNEL_CODE = 220001;

/** Why a destination that cannot receive messages gets none. Shown to workspace members. */
function undeliverableReason(destination: TenantDestinationItem | undefined): string {
  if (!destination) return "Not sent: this repository has no Discord destination";
  if (destination.status !== "inactive") return "Not sent: the setup of the Discord destination is incomplete";
  return destination.inactive_reason === "webhook_deleted"
    ? "Not sent: the webhook no longer exists in Discord"
    : "Not sent: the Discord destination is inactive";
}

/** Why Discord refused a message for good. Shown to workspace members, so without the raw reply. */
function refusalReason({ targetGone, code, statusCode }: NotificationResult): string {
  if (targetGone) return "Not sent: the webhook no longer exists in Discord";
  if (code === FORUM_CHANNEL_CODE) return "Not sent: the webhook belongs to a forum channel, and Syncro can only post to text channels";
  const details = [statusCode && `status ${statusCode}`, code && `code ${code}`].filter(Boolean).join(", ");
  return `Not sent: Discord refused the message${details ? ` (${details})` : ""}`;
}

// Instantiate providers once per Lambda cold start (reused across warm invocations)
const discordProvider = new DiscordProvider();

/**
 * Builds the generic NotificationPayload from an enriched push summary.
 * This is provider-agnostic — each provider formats it for their own API.
 */
function buildPayload(summary: PushEventSummary): NotificationPayload {
  return {
    type: "push",
    repoFullName: summary.repoFullName,
    repoUrl: summary.repoUrl,
    branch: summary.branch,
    pusherName: summary.pusherName,
    commits: summary.commits.map((c) => ({
      sha: c.id,
      shortSha: c.id.substring(0, 7),
      message: c.message,
      url: c.url,
      authorName: c.author.name,
    })),
    totalAdditions: summary.totalAdditions,
    totalDeletions: summary.totalDeletions,
    totalFilesChanged: summary.totalFilesChanged,
    changedFiles: summary.commits.flatMap((c) => c.allChangedFiles),
    compareUrl: summary.compareUrl,
    timestamp: new Date().toISOString(),
    commitsWithStats: summary.commitsWithStats,
  };
}

/** The name GitHub itself shows for deleted accounts. */
const DELETED_ACCOUNT_NAME = "ghost";

/**
 * Builds the generic NotificationPayload from a GitHub PR payload.
 */
export function buildPrPayload(
  payload: GitHubPullRequestPayload,
): NotificationPayload {
  const pr = payload.pull_request;
  const isMerged = pr.merged === true;
  const authorName = pr.user?.login ?? DELETED_ACCOUNT_NAME;

  return {
    type: "pull_request",
    repoFullName: payload.repository.full_name,
    repoUrl: payload.repository.html_url,
    branch: pr.base.ref,
    pusherName: authorName,
    commits: [],
    totalAdditions: pr.additions ?? 0,
    totalDeletions: pr.deletions ?? 0,
    totalFilesChanged: pr.changed_files ?? 0,
    changedFiles: [],
    compareUrl: pr.html_url,
    timestamp: new Date().toISOString(),
    pullRequest: {
      action: payload.action,
      number: pr.number,
      title: pr.title,
      body: pr.body,
      url: pr.html_url,
      authorName,
      authorAvatarUrl: pr.user?.avatar_url,
      baseBranch: pr.base.ref,
      headBranch: pr.head.ref,
      merged: isMerged,
      draft: pr.draft,
    },
  };
}

let secretReader: DestinationSecretReader | undefined;

/** The per-container destination-secret reader (created on first use). */
function reader(): DestinationSecretReader {
  if (!secretReader) secretReader = createDestinationSecretReader();
  return secretReader;
}

/** Test hook: replace the destination-secret reader. */
export function setDestinationSecretReaderForTests(testReader: DestinationSecretReader | undefined): void {
  secretReader = testReader;
}

/** Never throws: if it fails, the next message to the same webhook tries again. */
async function deactivate(destination: TenantDestinationItem): Promise<void> {
  const context = { workspaceId: destination.workspace_id, destinationId: destination.destination_id };
  try {
    if (await deactivateDeletedWebhook(destination)) {
      logger.warn("Destination deactivated: its webhook was deleted in Discord", context);
    }
  } catch (error) {
    logger.error("Destination with a deleted webhook could not be deactivated", {
      ...context,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Sends `payload` to the repository's destination, if it has a deliverable one.
 *
 * @returns why nothing was sent and a later attempt would not help, or
 *   `undefined` if the message is in the channel.
 * @throws {TemporaryDispatchError} if nothing was sent and a later attempt may succeed.
 */
async function dispatchToTarget(
  repoId: string,
  deliveryId: string,
  payload: NotificationPayload,
  target: WebhookTarget,
  deadline?: Deadline,
): Promise<string | undefined> {
  const { repo, destination } = target;
  if (!destination || !isDeliverableDestination(destination)) {
    logger.warn("No deliverable destination for repo; nothing sent", {
      repo: payload.repoFullName,
      destinationId: repo.discord_destination_id,
      status: destination?.status,
    });
    return undeliverableReason(destination);
  }

  const channel = discordProvider.channel;
  const destinationId = destination.destination_id;
  const { notificationId, alreadySent } = await createNotificationRecord(
    repoId,
    deliveryId,
    channel,
    destinationId,
    repo.workspace_id,
  );

  // A retry of the same GitHub delivery must not post the same message twice.
  if (alreadySent) {
    logger.info("Notification already sent by an earlier attempt, skipping", { channel, repo: payload.repoFullName, destinationId });
    return undefined;
  }

  // Read the webhook URL only under the name derived from the repository's own workspace.
  let targetUrl: string;
  try {
    const expectedName = deriveDestinationParamName(repo.workspace_id, destinationId, getBaseEnv().SSM_PARAM_PREFIX);
    targetUrl = await reader().read(destination.secret_ref!, expectedName);
  } catch (error) {
    const code = error instanceof DestinationSecretError ? error.code : "secret_unavailable";
    await markNotificationFailed(repoId, notificationId, code);
    logger.error("Destination webhook URL unavailable; nothing sent", { channel, repo: payload.repoFullName, destinationId, reason: code });
    if (error instanceof DestinationSecretError && error.temporary) {
      throw new TemporaryDispatchError("The Discord webhook URL could not be read (temporary problem)");
    }
    return "Not sent: the saved webhook URL could not be read";
  }

  let result: NotificationResult;
  try {
    result = await discordProvider.send(payload, targetUrl, { deadline });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    await markNotificationFailed(repoId, notificationId, errorMessage);
    logger.error("Unexpected notification provider exception", {
      channel,
      repo: payload.repoFullName,
      destinationId,
      error: errorMessage,
    });
    return "Not sent: something went wrong while sending the message";
  }

  if (!result.success) {
    await markNotificationFailed(repoId, notificationId, result.error ?? "Unknown error", result.retryCount);
    logger.error("Notification delivery failed", {
      channel,
      repo: payload.repoFullName,
      destinationId,
      error: result.error,
      retryCount: result.retryCount,
      temporary: result.temporary === true,
    });
    if (result.targetGone) await deactivate(destination);
    if (result.temporary) {
      // Shown to workspace members, so without the raw reply, which can be an HTML error page.
      const status = result.statusCode ? `, status ${result.statusCode}` : "";
      throw new TemporaryDispatchError(`Discord did not accept the message (temporary problem${status})`);
    }
    return refusalReason(result);
  }

  try {
    await markNotificationSent(repoId, notificationId, result.messageId);
  } catch (error) {
    // The message is in the channel. Failing here would lead to a second attempt
    // that posts it again, so an outdated record is the smaller problem.
    logger.error("Notification sent, but its record could not be updated", {
      channel,
      repo: payload.repoFullName,
      destinationId,
      error: error instanceof Error ? error.message : String(error),
    });
    return undefined;
  }
  logger.info("Notification delivered", {
    channel,
    repo: payload.repoFullName,
    destinationId,
    retried: result.retried,
    retryCount: result.retryCount,
  });
  return undefined;
}

/**
 * Sends notifications for a push event to the repository's destination.
 * Returns why nothing was sent, if that is final (see `dispatchToTarget`).
 */
export async function dispatchPushNotification(
  summary: PushEventSummary,
  target: WebhookTarget,
  deadline?: Deadline,
): Promise<string | undefined> {
  const payload = buildPayload(summary);
  return dispatchToTarget(summary.repoId, summary.deliveryId, payload, target, deadline);
}

/**
 * Sends notifications for a pull request event to the repository's destination.
 * Returns why nothing was sent, if that is final (see `dispatchToTarget`).
 */
export async function dispatchPullRequestNotification(
  payload: GitHubPullRequestPayload,
  target: WebhookTarget,
  deliveryId: string,
  deadline?: Deadline,
): Promise<string | undefined> {
  const notifPayload = buildPrPayload(payload);
  const repoId = String(payload.repository.id);
  return dispatchToTarget(repoId, deliveryId, notifPayload, target, deadline);
}
