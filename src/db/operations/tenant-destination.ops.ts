/**
 * Discord destinations owned by workspaces (`WS#<ws>/DEST#<uuid>`).
 *
 * The webhook URL itself never touches DynamoDB, logs or API responses: it
 * goes only to SSM through a `DestinationSecretWriter`, under a parameter name
 * derived here from the caller's workspace and the destination ID. DynamoDB
 * keeps `secret_ref {name, version}` plus the non-secret webhook ID for a
 * masked display.
 *
 * SSM and DynamoDB cannot share a transaction, so creation runs in steps:
 * 1. one transaction reserves capacity and writes the item as `pending_secret`:
 *    item absent; workspace active, with fewer than `activeDestinations` active
 *    and `totalDestinations` saved; service-wide parameter count below the ceiling;
 * 2. the URL is written to SSM (never overwriting an existing parameter);
 * 3. the item becomes `active` with the parameter version.
 * If step 2 fails, step 1 is undone (item deleted, all counters restored). If
 * step 3 fails, the item and the workspace's slots are released but the
 * service-wide count is kept, because the parameter now exists and still uses
 * quota.
 * A `pending_secret` destination never receives notifications. If the process
 * dies between steps, the item stays pending; the workspace's next create
 * releases it.
 *
 * Deactivation keeps the parameter (only the operator tool deletes parameters),
 * so it frees an active slot but neither a saved one nor service-wide capacity.
 * The webhook sender also deactivates a destination whose webhook was deleted.
 *
 * PROVISIONAL: these operations and their types may still change once the
 * IAM permission tests for the writer and reader roles are in place.
 */

import { randomUUID } from "crypto";
import { GetCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "../client";
import { DEST_SK_PREFIX, tableName, tenantKeys } from "../table";
import { decodeCursor, encodeCursor } from "../cursor";
import { getBaseEnv } from "../../config/env";
import {
  PENDING_DESTINATION_MAX_AGE_MS,
  REQUEST_LIMITS,
  SSM_DESTINATION_PARAMS,
  WORKSPACE_LIMITS,
} from "../../contracts/constants";
import { ContractError } from "../../contracts/errors";
import { isValidId } from "../../contracts/ids";
import { fieldSchemas } from "../../contracts/schemas";
import type {
  DestinationRecord,
  DestinationSecretWriter,
  PageRequest,
  WorkspaceContext,
} from "../../contracts/data-ops";
import type { Page } from "../../contracts/dto";
import type { TenantDestinationItem, WorkspaceItem } from "../../types/tenant.types";
import { deriveDestinationParamName } from "../../secrets/param-names";
import { validateDiscordWebhookUrl } from "../../utils/url-validator";
import { requireRole } from "../../tenancy/context";
import { cancellationReasons, isConditionalCheckFailed } from "../dynamo-errors";
import { sendTransaction, type TxItem } from "../transaction";
import { logger } from "../../utils/logger";

/** True when a destination may receive notifications (never while `pending_secret`). */
export function isDeliverableDestination(item: Pick<TenantDestinationItem, "status" | "secret_ref"> | undefined): boolean {
  return item?.status === "active" && item.secret_ref !== undefined;
}

function toRecord(item: TenantDestinationItem): DestinationRecord {
  return {
    destinationId: item.destination_id,
    workspaceId: item.workspace_id,
    provider: "discord",
    displayName: item.display_name,
    status: item.status,
    ...(item.inactive_reason ? { inactiveReason: item.inactive_reason } : {}),
    webhookId: item.webhook_id,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
  };
}

function parseDisplayName(raw: unknown): string {
  const parsed = fieldSchemas.displayName.safeParse(raw);
  if (!parsed.success) throw new ContractError("invalid_request");
  return parsed.data;
}

/** Validates a Discord webhook URL; returns the canonical URL and its non-secret webhook ID. */
function parseWebhookUrl(raw: unknown): { url: string; webhookId: string } {
  if (typeof raw !== "string" || raw.length > REQUEST_LIMITS.webhookUrlMax) throw new ContractError("invalid_webhook_url");
  const result = validateDiscordWebhookUrl(raw);
  const match = result.cleanedUrl?.match(/\/api\/webhooks\/(\d+)\//);
  if (!result.valid || !result.cleanedUrl || !match) throw new ContractError("invalid_webhook_url");
  return { url: result.cleanedUrl, webhookId: match[1] };
}

function paramName(ctx: WorkspaceContext, destinationId: string): string {
  return deriveDestinationParamName(ctx.workspaceId, destinationId, getBaseEnv().SSM_PARAM_PREFIX);
}

async function readDestination(ctx: WorkspaceContext, destinationId: string): Promise<TenantDestinationItem | undefined> {
  const out = await ddb.send(
    new GetCommand({ TableName: tableName(), Key: tenantKeys.destination(ctx.workspaceId, destinationId), ConsistentRead: true }),
  );
  const item = out.Item as TenantDestinationItem | undefined;
  return item && item.workspace_id === ctx.workspaceId ? item : undefined;
}

/**
 * Takes or frees an active slot. `saved` also takes or frees a saved one, for
 * changes that add or delete a destination.
 */
const destinationSlot = (ctx: Pick<WorkspaceContext, "workspaceId">, delta: 1 | -1, { saved }: { saved: boolean }): TxItem => {
  const taking = delta === 1;
  const conditions = taking
    ? ["#status = :active", "(attribute_not_exists(active_destination_count) OR active_destination_count < :max)"]
    : ["active_destination_count > :zero"];
  if (saved) {
    conditions.push(
      taking ? "(attribute_not_exists(destination_count) OR destination_count < :maxTotal)" : "destination_count > :zero",
    );
  }
  return {
    Update: {
      TableName: tableName(),
      Key: tenantKeys.workspace(ctx.workspaceId),
      UpdateExpression: `ADD active_destination_count :delta${saved ? ", destination_count :delta" : ""}`,
      ConditionExpression: conditions.join(" AND "),
      ...(taking ? { ExpressionAttributeNames: { "#status": "status" } } : {}),
      ExpressionAttributeValues: taking
        ? {
            ":delta": 1,
            ":active": "active",
            ":max": WORKSPACE_LIMITS.activeDestinations,
            ...(saved ? { ":maxTotal": WORKSPACE_LIMITS.totalDestinations } : {}),
          }
        : { ":delta": -1, ":zero": 0 },
      ReturnValuesOnConditionCheckFailure: "ALL_OLD",
    },
  };
};

const globalCounter = (delta: 1 | -1): TxItem => ({
  Update: {
    TableName: tableName(),
    Key: tenantKeys.ssmDestParamCounter(),
    UpdateExpression: "ADD #count :delta",
    ConditionExpression: delta === 1 ? "attribute_not_exists(#count) OR #count < :ceiling" : "#count > :zero",
    ExpressionAttributeNames: { "#count": "count" },
    ExpressionAttributeValues: delta === 1 ? { ":delta": 1, ":ceiling": SSM_DESTINATION_PARAMS.ceiling } : { ":delta": -1, ":zero": 0 },
  },
});

/**
 * Deletes a destination that never became active and frees its slots. When its
 * URL is or may be `stored`, the service-wide count is kept, because the
 * parameter still uses capacity. Never throws; logs on failure.
 */
async function release(ctx: WorkspaceContext, destinationId: string, { stored }: { stored: boolean }): Promise<void> {
  const items: TxItem[] = [
    {
      Delete: {
        TableName: tableName(),
        Key: tenantKeys.destination(ctx.workspaceId, destinationId),
        ConditionExpression: "#status = :pending",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: { ":pending": "pending_secret" },
      },
    },
    destinationSlot(ctx, -1, { saved: true }),
  ];
  if (!stored) items.push(globalCounter(-1));
  try {
    await sendTransaction(items);
  } catch {
    // The item stays `pending_secret`: never a delivery target. Counters may be
    // overstated by one until an operator corrects them.
    logger.error("Destination create compensation failed", { destinationId });
  }
}

/** Releases destinations left `pending_secret` by a create that died part-way. Never throws. */
async function releaseAbandoned(ctx: WorkspaceContext, nowMs: number): Promise<void> {
  try {
    const out = await ddb.send(
      new QueryCommand({
        TableName: tableName(),
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :dest)",
        FilterExpression: "#status = :pending AND created_at < :cutoff",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: {
          ":pk": tenantKeys.workspace(ctx.workspaceId).PK,
          ":dest": DEST_SK_PREFIX,
          ":pending": "pending_secret",
          ":cutoff": new Date(nowMs - PENDING_DESTINATION_MAX_AGE_MS).toISOString(),
        },
        ConsistentRead: true,
      }),
    );
    for (const item of (out.Items ?? []) as TenantDestinationItem[]) {
      logger.warn("Releasing an abandoned destination", { destinationId: item.destination_id });
      // Unknown whether the URL was written, and this role cannot read it back.
      await release(ctx, item.destination_id, { stored: true });
    }
  } catch {
    // Clean-up must not stop the create that triggered it.
    logger.error("Abandoned destination clean-up failed");
  }
}

export async function createDestination(
  ctx: WorkspaceContext,
  input: { displayName: string; webhookUrl: string },
  writer: DestinationSecretWriter,
  nowMs: number = Date.now(),
): Promise<DestinationRecord> {
  // Data-layer minimum is admin (owner or admin); the HTTP route table may require more.
  requireRole(ctx, "admin");
  const displayName = parseDisplayName(input.displayName);
  const { url, webhookId } = parseWebhookUrl(input.webhookUrl);

  const destinationId = randomUUID();
  const name = paramName(ctx, destinationId);
  const now = new Date(nowMs).toISOString();
  const item: TenantDestinationItem = {
    ...tenantKeys.destination(ctx.workspaceId, destinationId),
    destination_id: destinationId,
    workspace_id: ctx.workspaceId,
    provider: "discord",
    display_name: displayName,
    status: "pending_secret",
    webhook_id: webhookId,
    created_at: now,
    updated_at: now,
  };

  await releaseAbandoned(ctx, nowMs);

  // Step 1: reserve.
  try {
    await sendTransaction([
      { Put: { TableName: tableName(), Item: item, ConditionExpression: "attribute_not_exists(PK)" } },
      destinationSlot(ctx, 1, { saved: true }),
      globalCounter(1),
    ]);
  } catch (error) {
    const reasons = cancellationReasons(error);
    if (reasons[1]?.code === "ConditionalCheckFailed") {
      const workspace = reasons[1].item as Partial<WorkspaceItem> | undefined;
      if (workspace?.status !== "active") throw new ContractError("not_found");
      // Reported first: deactivating a destination would not help here.
      const full = (workspace.destination_count ?? 0) >= WORKSPACE_LIMITS.totalDestinations;
      throw new ContractError(full ? "destination_total_reached" : "destination_limit_reached");
    }
    if (reasons[2]?.code === "ConditionalCheckFailed") {
      logger.error("Service-wide destination capacity reached");
      throw new ContractError("destination_capacity_reached");
    }
    throw error;
  }

  // Step 2: store the URL.
  let version: number;
  try {
    ({ version } = await writer.put(name, url, { overwrite: false }));
  } catch (error) {
    await release(ctx, destinationId, { stored: false });
    throw error instanceof ContractError ? error : new ContractError("secret_unavailable");
  }

  // Step 3: activate.
  try {
    await ddb.send(
      new UpdateCommand({
        TableName: tableName(),
        Key: tenantKeys.destination(ctx.workspaceId, destinationId),
        UpdateExpression: "SET #status = :active, secret_ref = :ref, updated_at = :now",
        ConditionExpression: "#status = :pending",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: { ":active": "active", ":pending": "pending_secret", ":ref": { name, version }, ":now": now },
      }),
    );
  } catch {
    // The update may have been applied and only its reply lost.
    const saved = await readDestination(ctx, destinationId).catch(() => undefined);
    if (saved?.status !== "active") {
      await release(ctx, destinationId, { stored: true });
      throw new ContractError("secret_unavailable");
    }
  }

  return toRecord({ ...item, status: "active", secret_ref: { name, version } });
}

export async function updateDestination(
  ctx: WorkspaceContext,
  destinationId: string,
  patch: { displayName?: string; isActive?: boolean },
  nowMs: number = Date.now(),
): Promise<DestinationRecord> {
  // Data-layer minimum is admin (owner or admin); the HTTP route table may require more.
  requireRole(ctx, "admin");
  if (!isValidId("destinationId", destinationId)) throw new ContractError("not_found");
  if (patch.displayName === undefined && patch.isActive === undefined) throw new ContractError("invalid_request");
  if (patch.isActive !== undefined && typeof patch.isActive !== "boolean") throw new ContractError("invalid_request");
  const displayName = patch.displayName === undefined ? undefined : parseDisplayName(patch.displayName);

  const current = await readDestination(ctx, destinationId);
  if (!current) throw new ContractError("not_found");
  if (current.status === "pending_secret") throw new ContractError("destination_not_active");

  const activating = patch.isActive === true && current.status === "inactive";
  const deactivating = patch.isActive === false && current.status === "active";
  const sets = ["updated_at = :now"];
  const values: Record<string, unknown> = { ":now": new Date(nowMs).toISOString(), ":was": current.status };
  if (displayName !== undefined) {
    sets.push("display_name = :name");
    values[":name"] = displayName;
  }
  if (activating || deactivating) {
    sets.push("#status = :next");
    values[":next"] = activating ? "active" : "inactive";
  }

  const items: TxItem[] = [
    {
      Update: {
        TableName: tableName(),
        Key: tenantKeys.destination(ctx.workspaceId, destinationId),
        UpdateExpression: `SET ${sets.join(", ")}${activating ? " REMOVE inactive_reason" : ""}`,
        ConditionExpression: "#status = :was",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: values,
      },
    },
  ];
  if (activating) items.push(destinationSlot(ctx, 1, { saved: false }));
  if (deactivating) items.push(destinationSlot(ctx, -1, { saved: false }));

  try {
    await sendTransaction(items);
  } catch (error) {
    const reasons = cancellationReasons(error);
    if (reasons[0]?.code === "ConditionalCheckFailed") throw new ContractError("not_found"); // changed concurrently
    if (activating && reasons[1]?.code === "ConditionalCheckFailed") {
      throw new ContractError(reasons[1].item?.status === "active" ? "destination_limit_reached" : "not_found");
    }
    throw error;
  }
  return toRecord((await readDestination(ctx, destinationId))!);
}

/**
 * Deactivates a destination because Discord reported its webhook as deleted.
 * `item` is the record the message was sent with. Returns `false`, changing
 * nothing, if the URL was replaced or the destination deactivated since.
 */
export async function deactivateDeletedWebhook(item: TenantDestinationItem): Promise<boolean> {
  try {
    await sendTransaction([
      {
        Update: {
          TableName: tableName(),
          Key: tenantKeys.destination(item.workspace_id, item.destination_id),
          UpdateExpression: "SET #status = :inactive, inactive_reason = :reason, updated_at = :now",
          ConditionExpression: "#status = :active AND secret_ref.#version = :version",
          ExpressionAttributeNames: { "#status": "status", "#version": "version" },
          ExpressionAttributeValues: {
            ":inactive": "inactive",
            ":active": "active",
            ":reason": "webhook_deleted",
            ":version": item.secret_ref?.version ?? 0,
            ":now": new Date().toISOString(),
          },
        },
      },
      destinationSlot({ workspaceId: item.workspace_id }, -1, { saved: false }),
    ]);
    return true;
  } catch (error) {
    if (cancellationReasons(error)[0]?.code === "ConditionalCheckFailed") return false;
    throw error;
  }
}

export async function replaceDestinationWebhook(
  ctx: WorkspaceContext,
  destinationId: string,
  webhookUrl: string,
  writer: DestinationSecretWriter,
  nowMs: number = Date.now(),
): Promise<DestinationRecord> {
  // Data-layer minimum is admin (owner or admin); the HTTP route table may require more.
  requireRole(ctx, "admin");
  if (!isValidId("destinationId", destinationId)) throw new ContractError("not_found");
  const { url, webhookId } = parseWebhookUrl(webhookUrl);

  const current = await readDestination(ctx, destinationId);
  if (!current) throw new ContractError("not_found");
  if (current.status !== "active") throw new ContractError("destination_not_active");
  const name = paramName(ctx, destinationId);
  if (current.secret_ref?.name !== name) {
    logger.error("Stored destination secret reference does not match its derived name", { destinationId });
    throw new ContractError("secret_unavailable");
  }

  const { version } = await writer.put(name, url, { overwrite: true });

  try {
    await ddb.send(
      new UpdateCommand({
        TableName: tableName(),
        Key: tenantKeys.destination(ctx.workspaceId, destinationId),
        UpdateExpression: "SET secret_ref = :ref, webhook_id = :hook, updated_at = :now",
        ConditionExpression: "#status = :active AND secret_ref.#name = :name",
        ExpressionAttributeNames: { "#status": "status", "#name": "name" },
        ExpressionAttributeValues: {
          ":ref": { name, version },
          ":hook": webhookId,
          ":now": new Date(nowMs).toISOString(),
          ":active": "active",
          ":name": name,
        },
      }),
    );
  } catch (error) {
    // The new version exists but is not referenced: delivery keeps using the old one.
    if (isConditionalCheckFailed(error)) throw new ContractError("destination_not_active");
    throw new ContractError("secret_unavailable");
  }
  return toRecord((await readDestination(ctx, destinationId))!);
}

export async function getDestination(ctx: WorkspaceContext, destinationId: string): Promise<DestinationRecord | null> {
  if (!isValidId("destinationId", destinationId)) return null;
  const item = await readDestination(ctx, destinationId);
  return item ? toRecord(item) : null;
}

export async function listDestinations(ctx: WorkspaceContext, page: PageRequest): Promise<Page<DestinationRecord>> {
  const pk = tenantKeys.workspace(ctx.workspaceId).PK;
  const startKey = decodeCursor(ctx.workspaceId, page.cursor, "table", (k) => k.PK === pk && k.SK.startsWith(DEST_SK_PREFIX));
  const out = await ddb.send(
    new QueryCommand({
      TableName: tableName(),
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :dest)",
      ExpressionAttributeValues: { ":pk": pk, ":dest": DEST_SK_PREFIX },
      Limit: page.limit,
      ExclusiveStartKey: startKey,
    }),
  );
  const items = (out.Items ?? []) as TenantDestinationItem[];
  return { items: items.map(toRecord), nextCursor: encodeCursor(ctx.workspaceId, out.LastEvaluatedKey) };
}
