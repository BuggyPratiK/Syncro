/**
 * Delivery history (the ledger).
 *
 * A delivery appears in a workspace's history only once it has been stamped
 * for that workspace (processed or failed on the workspace delivery path).
 * Ignored deliveries are never stamped and never listed; deliveries from
 * before a repository belonged to a workspace stay invisible.
 *
 * Children (notifications and commits) are readable only through a delivery
 * stamped with the caller's workspace, and every child must itself carry the
 * same `workspace_id`. Access depends on the delivery's stamp, not on who owns
 * the repository today, so a workspace keeps its own history and never sees
 * another workspace's.
 */

import { GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "../client";
import { keys, tableName, tenantGsiKeys } from "../table";
import { decodeCursor, encodeCursor } from "../cursor";
import type { PageRequest, WorkspaceContext } from "../../contracts/data-ops";
import type { DeliveryDto, DeliverySummaryDto, Page } from "../../contracts/dto";
import type { CommitItem, DeliveryItem, NotificationItem } from "../../types/dynamodb.types";
import type { DeliverySummaryAttribute } from "../../types/tenant.types";
import { redactText, sanitizeErrorForStorage } from "../../utils/redact";

/**
 * Reading one delivery's commits is bounded: at most `maxPages` pages of
 * `pageSize` items, enough for the 2,048 commits GitHub sends at most. If items
 * remain after that, the read fails closed with
 * `DeliveryChildrenIncompleteError` rather than returning a partial list.
 */
const commitRead = { pageSize: 500, maxPages: 5 };

/** Test hook: shrink the commit read bounds (undefined restores the defaults). */
export function setCommitReadLimitsForTests(limits: { pageSize: number; maxPages: number } | undefined): void {
  commitRead.pageSize = limits?.pageSize ?? 500;
  commitRead.maxPages = limits?.maxPages ?? 5;
}

/** The delivery's commits could not all be read within the bound; nothing partial is returned. */
export class DeliveryChildrenIncompleteError extends Error {
  constructor() {
    super("Delivery children exceed the commit read limit");
    this.name = "DeliveryChildrenIncompleteError";
  }
}

function deliveryIdOf(item: { PK: string }): string {
  return item.PK.slice("DELIVERY#".length);
}

function toSummaryDto(s: DeliverySummaryAttribute | undefined, fallbackEvent: string): DeliverySummaryDto {
  return {
    repoFullName: s?.repo_full_name ?? "",
    eventType: s?.event_type ?? fallbackEvent,
    ...(s?.branch !== undefined ? { branch: s.branch } : {}),
    ...(s?.action !== undefined ? { action: s.action } : {}),
    ...(s?.commit_count !== undefined ? { commitCount: s.commit_count } : {}),
    ...(s?.head_short_sha !== undefined ? { headShortSha: s.head_short_sha } : {}),
    ...(s?.pr_number !== undefined ? { prNumber: s.pr_number } : {}),
    // Masked again on read, like the error text below.
    ...(s?.title !== undefined ? { title: redactText(s.title) } : {}),
    ...(s?.merged !== undefined ? { merged: s.merged } : {}),
  };
}

function toDeliveryDto(item: DeliveryItem): DeliveryDto {
  return {
    deliveryId: deliveryIdOf(item),
    // A finished delivery with an error sent nothing and is not tried again.
    status: item.status === "processed" && !item.error_message ? "processed" : "failed",
    receivedAt: item.received_at,
    ...(item.processed_at ? { processedAt: item.processed_at } : {}),
    summary: toSummaryDto(item.summary, item.event_type),
    // Stored text is already masked; masking again on read is a cheap second guard.
    ...(item.error_message ? { errorMessage: sanitizeErrorForStorage(item.error_message) } : {}),
  };
}

/** The workspace's ledger, newest first. Only processed or failed deliveries stamped for it. */
export async function listDeliveries(ctx: WorkspaceContext, page: PageRequest): Promise<Page<DeliveryDto>> {
  const gsi = tenantGsiKeys.deliveries(ctx.workspaceId);
  const startKey = decodeCursor(
    ctx.workspaceId,
    page.cursor,
    "index",
    (k) => k.GSI1PK === gsi && k.PK.startsWith("DELIVERY#") && k.SK === k.PK,
  );
  const out = await ddb.send(
    new QueryCommand({
      TableName: tableName(),
      IndexName: "type-index",
      KeyConditionExpression: "GSI1PK = :gsi",
      ExpressionAttributeValues: { ":gsi": gsi },
      ScanIndexForward: false,
      Limit: page.limit,
      ExclusiveStartKey: startKey,
    }),
  );
  const items = ((out.Items ?? []) as DeliveryItem[]).filter(
    (d) => d.workspace_id === ctx.workspaceId && (d.status === "processed" || d.status === "failed"),
  );
  return { items: items.map(toDeliveryDto), nextCursor: encodeCursor(ctx.workspaceId, out.LastEvaluatedKey) };
}

export interface DeliveryChildren {
  notifications: Array<{
    channel: string;
    destinationId?: string;
    status: NotificationItem["status"];
    retryCount: number;
    sentAt?: string;
    failedAt?: string;
    errorMessage?: string;
  }>;
  commits: Array<{
    sha: string;
    shortSha: string;
    message: string;
    authorName: string;
    branch: string;
    additions: number;
    deletions: number;
    filesChanged: number;
    url: string;
    committedAt: string;
  }>;
}

/**
 * Notifications and commits of one delivery, or `null` when the delivery is
 * not stamped for the caller's workspace. Internal: no public route or DTO yet.
 * Throws `DeliveryChildrenIncompleteError` instead of returning a partial list.
 */
export async function getDeliveryChildren(ctx: WorkspaceContext, deliveryId: string): Promise<DeliveryChildren | null> {
  if (typeof deliveryId !== "string" || !/^[A-Za-z0-9-]{1,64}$/.test(deliveryId)) return null;
  const out = await ddb.send(new GetCommand({ TableName: tableName(), Key: keys.delivery(deliveryId), ConsistentRead: true }));
  const delivery = out.Item as DeliveryItem | undefined;
  if (!delivery || delivery.workspace_id !== ctx.workspaceId) return null;
  if (delivery.status !== "processed" && delivery.status !== "failed") return null;

  const repoPk = `REPO#${delivery.github_repo_id}`;
  const notifOut = await ddb.send(
    new QueryCommand({
      TableName: tableName(),
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
      ExpressionAttributeValues: { ":pk": repoPk, ":prefix": `NOTIF#${deliveryId}#` },
    }),
  );
  const notifications = ((notifOut.Items ?? []) as NotificationItem[])
    .filter((n) => n.workspace_id === ctx.workspaceId)
    .map((n) => ({
      channel: n.channel,
      ...(n.destination_id ? { destinationId: n.destination_id } : {}),
      status: n.status,
      retryCount: n.retry_count,
      ...(n.sent_at ? { sentAt: n.sent_at } : {}),
      ...(n.failed_at ? { failedAt: n.failed_at } : {}),
      ...(n.error_message ? { errorMessage: sanitizeErrorForStorage(n.error_message) } : {}),
    }));

  const commits: DeliveryChildren["commits"] = [];
  let startKey: Record<string, unknown> | undefined;
  for (let pageNo = 0; ; pageNo++) {
    if (pageNo >= commitRead.maxPages) throw new DeliveryChildrenIncompleteError();
    const page = await ddb.send(
      new QueryCommand({
        TableName: tableName(),
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
        FilterExpression: "workspace_id = :ws",
        ExpressionAttributeValues: { ":pk": repoPk, ":prefix": `COMMIT#${deliveryId}#`, ":ws": ctx.workspaceId },
        Limit: commitRead.pageSize,
        ExclusiveStartKey: startKey,
      }),
    );
    for (const c of (page.Items ?? []) as CommitItem[]) {
      commits.push({
        sha: c.sha,
        shortSha: c.short_sha,
        message: c.message,
        authorName: c.author_name,
        branch: c.branch,
        additions: c.additions,
        deletions: c.deletions,
        filesChanged: c.files_changed,
        url: c.github_url,
        committedAt: c.committed_at,
      });
    }
    startKey = page.LastEvaluatedKey;
    if (!startKey) break;
  }

  return { notifications, commits };
}
