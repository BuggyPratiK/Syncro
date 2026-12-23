/**
 * Deletes a workspace with everything Syncro stored for it.
 *
 * The workspace has to be suspended first. That is the step that can be undone,
 * and it stops new data: requests that were already running finish while the
 * operator starts this command and confirms it.
 *
 * SSM and DynamoDB cannot share a transaction and there can be thousands of
 * records, so this takes many steps. The workspace item, which every step is
 * found through, goes last: after an interruption, running the command again
 * finishes the job. A partly deleted workspace should not be unsuspended.
 *
 * Not covered, because they expire by themselves: rate-limit counters, GitHub
 * listings and OAuth states (minutes), ignored deliveries, which name no
 * customer, and logs (30 days).
 */

import { BatchWriteCommand } from "@aws-sdk/lib-dynamodb";
import { DeleteParametersCommand, DescribeParametersCommand } from "@aws-sdk/client-ssm";
import { backoffMs, sleep } from "../../src/db/dynamo-errors";
import type { TxItem } from "../../src/db/transaction";
import { DEST_SK_PREFIX, tenantGsiKeys, tenantKeys } from "../../src/db/table";
import { deriveDestinationParamName } from "../../src/secrets/param-names";
import { isDestinationParamName } from "../../src/secrets/destination-secrets";
import type { DeliveryItem } from "../../src/types/dynamodb.types";
import type {
  TenantDestinationItem,
  UserProfileItem,
  WorkspaceItem,
  WorkspaceMemberItem,
} from "../../src/types/tenant.types";
import { OperatorError, type OperatorContext, type Plan } from "./plan";
import { get, queryAll, queryPartition, type Key } from "./read";
import { listRepos, planAccountRelease } from "./release";
import { write } from "./write";

const BATCH_SIZE = 25;
const MAX_BATCH_ATTEMPTS = 8;

// ─── History ─────────────────────────────────────────────────────────────────

/** Keys of the workspace's commit and notification records, and of its deliveries. */
async function findHistory(ctx: OperatorContext, workspaceId: string): Promise<{ records: Key[]; deliveries: Key[] }> {
  const [deliveries, repos] = await Promise.all([
    queryAll<Key & Pick<DeliveryItem, "github_repo_id">>(ctx, {
      IndexName: "type-index",
      KeyConditionExpression: "GSI1PK = :gsi",
      ProjectionExpression: "PK, SK, github_repo_id",
      ExpressionAttributeValues: { ":gsi": tenantGsiKeys.deliveries(workspaceId) },
    }),
    listRepos(ctx, workspaceId),
  ]);

  // Deliveries also name repositories that were released since.
  const repoIds = new Set([...repos, ...deliveries].map((item) => item.github_repo_id));
  const records: Key[] = [];
  for (const repoId of repoIds) {
    for (const prefix of ["COMMIT#", "NOTIF#"]) {
      records.push(
        ...(await queryAll<Key>(ctx, {
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
          // A repository's records can come from several workspaces, one after another.
          FilterExpression: "workspace_id = :ws",
          ProjectionExpression: "PK, SK",
          ExpressionAttributeValues: { ":pk": tenantKeys.repo(repoId).PK, ":sk": prefix, ":ws": workspaceId },
          ConsistentRead: true,
        })),
      );
    }
  }
  return { records, deliveries };
}

async function deleteItems({ doc, table }: OperatorContext, keys: Key[]): Promise<void> {
  for (let i = 0; i < keys.length; i += BATCH_SIZE) {
    let requests = keys.slice(i, i + BATCH_SIZE).map(({ PK, SK }) => ({ DeleteRequest: { Key: { PK, SK } } }));
    for (let attempt = 1; requests.length > 0; attempt++) {
      if (attempt > MAX_BATCH_ATTEMPTS) throw new OperatorError("Stopped: DynamoDB is too busy. Run it again to finish.");
      if (attempt > 1) await sleep(backoffMs(attempt));
      const out = await doc.send(new BatchWriteCommand({ RequestItems: { [table]: requests } }));
      requests = (out.UnprocessedItems?.[table] ?? []) as typeof requests;
    }
  }
}

// ─── Destinations ────────────────────────────────────────────────────────────

interface StoredDestination {
  id: string;
  paramName: string;
  /** Absent when only the URL is left, from a destination that could not be created completely. */
  item?: TenantDestinationItem;
}

async function findDestinations(ctx: OperatorContext, workspaceId: string): Promise<StoredDestination[]> {
  const nameFor = (id: string) => deriveDestinationParamName(workspaceId, id, ctx.paramPrefix);
  const found = new Map<string, StoredDestination>();

  for (const item of await queryPartition<TenantDestinationItem>(ctx, tenantKeys.workspace(workspaceId).PK, DEST_SK_PREFIX)) {
    const paramName = nameFor(item.destination_id);
    if (item.secret_ref && item.secret_ref.name !== paramName) {
      throw new OperatorError(`Destination ${item.destination_id} keeps its URL outside ${ctx.paramPrefix}. Set SSM_PARAM_PREFIX to match.`);
    }
    found.set(item.destination_id, { id: item.destination_id, paramName, item });
  }

  // Lists names only; the URLs themselves are never read.
  let NextToken: string | undefined;
  do {
    const page = await ctx.ssm.send(
      new DescribeParametersCommand({
        ParameterFilters: [{ Key: "Path", Option: "Recursive", Values: [`${ctx.paramPrefix}/ws/${workspaceId}`] }],
        NextToken,
      }),
    );
    for (const { Name = "" } of page.Parameters ?? []) {
      const id = Name.split("/").at(-2) ?? "";
      if (!isDestinationParamName(Name) || Name !== nameFor(id)) {
        throw new OperatorError("Found a parameter of this workspace with an unexpected name; nothing written");
      }
      if (!found.has(id)) found.set(id, { id, paramName: Name });
    }
    NextToken = page.NextToken;
  } while (NextToken);
  return [...found.values()];
}

async function deleteDestination(ctx: OperatorContext, workspaceId: string, destination: StoredDestination): Promise<void> {
  // The URL first: once the item is gone, only the listing above could find it.
  // One that does not exist is reported as invalid, which is fine here.
  await ctx.ssm.send(new DeleteParametersCommand({ Names: [destination.paramName] }));

  const counter = await get<{ count: number }>(ctx, tenantKeys.ssmDestParamCounter());
  const items: TxItem[] = [];
  if (destination.item) {
    items.push({ Delete: { TableName: ctx.table, Key: tenantKeys.destination(workspaceId, destination.id) } });
  }
  // Never below zero, and a wrong count must not stop a deletion.
  if (counter && counter.count > 0) {
    items.push({
      Update: {
        TableName: ctx.table,
        Key: tenantKeys.ssmDestParamCounter(),
        UpdateExpression: "ADD #count :minusOne",
        ConditionExpression: "#count > :zero",
        ExpressionAttributeNames: { "#count": "count" },
        ExpressionAttributeValues: { ":minusOne": -1, ":zero": 0 },
      },
    });
  }
  if (items.length > 0) await write(ctx, items);
}

// ─── Workspace and its people ────────────────────────────────────────────────

interface Member {
  userId: string;
  /** Their account was created with this workspace, so without it they could never get a new one. */
  deleteProfile: boolean;
  line: string;
}

async function findMembers(ctx: OperatorContext, workspaceId: string): Promise<Member[]> {
  const members = await queryPartition<WorkspaceMemberItem>(ctx, tenantKeys.workspace(workspaceId).PK, "MEMBER#");
  return Promise.all(
    members.map(async ({ user_id: userId }) => {
      const profile = await get<UserProfileItem>(ctx, tenantKeys.userProfile(userId));
      const own = profile?.bootstrap_workspace_id === workspaceId;
      // Deleting a suspended user's profile would let them sign up again.
      const deleteProfile = own && profile.status === "active";
      const outcome = deleteProfile ? "account deleted" : own ? "account kept, because it is suspended" : "only the membership is deleted";
      return { userId, deleteProfile, line: `  user ${userId}: ${outcome}` };
    }),
  );
}

async function deleteWorkspaceItem(ctx: OperatorContext, workspaceId: string, members: Member[]): Promise<void> {
  const remove = (Key: Key): TxItem => ({ Delete: { TableName: ctx.table, Key } });
  await write(ctx, [
    {
      Delete: {
        TableName: ctx.table,
        Key: tenantKeys.workspace(workspaceId),
        ConditionExpression: "#status = :suspended AND attribute_not_exists(github_user_id)",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: { ":suspended": "suspended" },
      },
    },
    ...members.flatMap(({ userId, deleteProfile }) => [
      remove(tenantKeys.workspaceMember(workspaceId, userId)),
      remove(tenantKeys.userMembership(userId, workspaceId)),
      ...(deleteProfile
        ? [
            {
              Delete: {
                TableName: ctx.table,
                Key: tenantKeys.userProfile(userId),
                ConditionExpression: "#status = :active",
                ExpressionAttributeNames: { "#status": "status" },
                ExpressionAttributeValues: { ":active": "active" },
              },
            },
          ]
        : []),
    ]),
  ]);
}

// ─── Plan ────────────────────────────────────────────────────────────────────

export async function planDeletion(ctx: OperatorContext, workspaceId: string): Promise<Plan> {
  const workspace = await get<WorkspaceItem>(ctx, tenantKeys.workspace(workspaceId));
  if (!workspace) throw new OperatorError("No such workspace in this table");

  const [history, destinations, members] = await Promise.all([
    findHistory(ctx, workspaceId),
    findDestinations(ctx, workspaceId),
    findMembers(ctx, workspaceId),
  ]);
  const github = workspace.github_user_id ? await planAccountRelease(ctx, workspace.github_user_id) : undefined;
  const lines = [
    `workspace ${workspaceId}: ${workspace.status}`,
    ...members.map((m) => m.line),
    `  ${destinations.length} Discord destinations with their stored URLs`,
    `  ${history.deliveries.length} deliveries, ${history.records.length} commit and notification records`,
    ...(github?.lines ?? ["  No GitHub account linked"]),
  ];
  if (workspace.status !== "suspended") {
    return { lines: [...lines, "Suspend this workspace first, then run this again."] };
  }

  return {
    lines: [...lines, "Everything above is deleted for good. This cannot be undone."],
    apply: async () => {
      // Listed again: events may have been recorded since the plan was shown.
      const { records, deliveries } = await findHistory(ctx, workspaceId);
      // Deliveries after the records, because they lead to those of released repositories.
      await deleteItems(ctx, records);
      await deleteItems(ctx, deliveries);
      for (const destination of await findDestinations(ctx, workspaceId)) {
        await deleteDestination(ctx, workspaceId, destination);
      }
      await github?.apply?.();
      await deleteWorkspaceItem(ctx, workspaceId, members);
    },
  };
}
