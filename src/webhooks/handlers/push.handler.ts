/**
 * Push event handler.
 * Orchestrates the full pipeline for a GitHub push event:
 * resolve the owning workspace → filter branch → limit → enrich → notify → record the
 * delivery in the workspace's history → persist commits.
 *
 * Deliveries that do not belong to an active workspace (or are filtered out)
 * are marked ignored with a reason code and never appear in any history.
 */

import { GitHubPushPayload } from "../../types/github.types";
import { consumeEventLimit } from "../event-limit";
import { resolveWebhookTarget } from "../resolve-target";
import { announcedCommits } from "../../services/announced-commits";
import { enrichPushEvent } from "../../services/enrichment.service";
import { dispatchPushNotification } from "../../notifications/engine";
import { saveCommits } from "../../db/operations/commit.ops";
import {
  markDeliveryProcessed,
  markDeliveryFailed,
  markDeliveryIgnored,
  type DeliveryStamp,
} from "../../db/operations/delivery.ops";
import { branchFromRef, shortSha } from "../../utils/format";
import { logger } from "../../utils/logger";
import { sanitizeTitleForStorage } from "../../utils/redact";
import type { Deadline } from "../../utils/deadline";

export async function handlePushEvent(
  payload: GitHubPushPayload,
  deliveryId: string,
  installationId: number,
  deadline?: Deadline,
): Promise<void> {
  const repoId = String(payload.repository.id);
  const branch = branchFromRef(payload.ref);

  const resolved = await resolveWebhookTarget(repoId, installationId);
  if (!resolved.ok) {
    logger.info("Push event ignored", { repo: payload.repository.full_name, reason: resolved.reason });
    await markDeliveryIgnored(deliveryId, resolved.reason);
    return;
  }
  const { target } = resolved;

  // Filter by watched branch
  if (branch !== target.repo.watched_branch) {
    logger.debug("Push event ignored — branch not watched", {
      branch,
      watchedBranch: target.repo.watched_branch,
      repo: payload.repository.full_name,
    });
    await markDeliveryIgnored(deliveryId, "branch_not_watched");
    return;
  }

  // Skip delete and tag events
  if (payload.deleted || payload.commits.length === 0) {
    logger.debug("Push event ignored — branch deleted or no commits", { repo: payload.repository.full_name });
    await markDeliveryIgnored(deliveryId, "event_not_supported");
    return;
  }

  // GitHub lists commits oldest first, so the last one is the head.
  const headCommit = payload.head_commit ?? payload.commits[payload.commits.length - 1];
  const title = sanitizeTitleForStorage(headCommit.message);

  const stamp: DeliveryStamp = {
    workspaceId: target.repo.workspace_id,
    summary: {
      repo_full_name: payload.repository.full_name,
      event_type: "push",
      branch,
      commit_count: announcedCommits(payload.commits).length,
      head_short_sha: shortSha(payload.after),
      ...(title ? { title } : {}),
    },
  };

  try {
    await consumeEventLimit(target.repo.workspace_id);

    // Enrich commit data from GitHub API
    const summary = await enrichPushEvent(payload, installationId, deliveryId, deadline);

    const notSentReason = await dispatchPushNotification(summary, target, deadline);

    await markDeliveryProcessed(deliveryId, stamp, notSentReason);

    // Last, so that a commit that cannot be stored never holds back the
    // notification or makes a finished delivery look failed.
    await saveCommits(repoId, deliveryId, branch, summary.commits, target.repo.workspace_id, deadline);

    logger.info(notSentReason ? "Push event finished without a message" : "Push event processed successfully", {
      workspaceId: stamp.workspaceId,
      repo: payload.repository.full_name,
      branch,
      commits: summary.commits.length,
      reason: notSentReason,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error("Push event processing failed", {
      workspaceId: stamp.workspaceId,
      repo: payload.repository.full_name,
      error: errorMessage,
    });
    await markDeliveryFailed(deliveryId, errorMessage, stamp);
    throw error; // Answered with 500, so that GitHub lists the delivery as failed
  }
}
