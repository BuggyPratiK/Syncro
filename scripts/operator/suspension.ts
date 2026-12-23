/**
 * Suspends or unsuspends one user or one workspace.
 *
 * The two are independent. Suspending a user closes the dashboard to them, but
 * their workspaces keep sending. Suspending a workspace stops its notifications
 * and hides it from the dashboard for every member. Both take effect on the
 * next request, because each request reads the status again.
 */

import { GetCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { tenantKeys } from "../../src/db/table";
import type {
  UserMembershipItem,
  UserProfileItem,
  WorkspaceItem,
  WorkspaceMemberItem,
} from "../../src/types/tenant.types";
import { OperatorError, type OperatorContext, type Plan } from "./plan";

export interface SuspensionTarget {
  kind: "user" | "workspace";
  id: string;
}

type Status = "active" | "suspended";
type Key = { PK: string; SK: string };

async function get<T>({ doc, table }: OperatorContext, key: Key): Promise<T | undefined> {
  const out = await doc.send(new GetCommand({ TableName: table, Key: key, ConsistentRead: true }));
  return out.Item as T | undefined;
}

async function query<T>({ doc, table }: OperatorContext, pk: string, skPrefix: string): Promise<T[]> {
  const items: T[] = [];
  let next: Record<string, unknown> | undefined;
  do {
    const page = await doc.send(
      new QueryCommand({
        TableName: table,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
        ExpressionAttributeValues: { ":pk": pk, ":sk": skPrefix },
        ConsistentRead: true,
        ExclusiveStartKey: next,
      }),
    );
    items.push(...((page.Items ?? []) as T[]));
    next = page.LastEvaluatedKey;
  } while (next);
  return items;
}

/** The other side of the target: a user's workspaces, or a workspace's members, each with its status. */
async function related(ctx: OperatorContext, target: SuspensionTarget, key: Key): Promise<string[]> {
  if (target.kind === "user") {
    const memberships = await query<UserMembershipItem>(ctx, key.PK, "MEMBERSHIP#");
    return Promise.all(
      memberships.map(async ({ workspace_id: id }) => {
        const workspace = await get<WorkspaceItem>(ctx, tenantKeys.workspace(id));
        return `  workspace ${id}: ${workspace?.status ?? "missing"}`;
      }),
    );
  }
  const members = await query<WorkspaceMemberItem>(ctx, key.PK, "MEMBER#");
  return Promise.all(
    members.map(async ({ user_id: id, role }) => {
      const profile = await get<UserProfileItem>(ctx, tenantKeys.userProfile(id));
      return `  ${role} ${id}: ${profile?.status ?? "missing"}`;
    }),
  );
}

const EFFECT = {
  user: {
    suspended: "This user can no longer use the dashboard. The workspaces above keep sending unless they are suspended too.",
    active: "This user can use the dashboard again.",
  },
  workspace: {
    suspended: "This workspace sends nothing more and nobody can open it. Events that arrive meanwhile are not sent later.",
    active: "This workspace sends notifications again and its members can open it.",
  },
} as const;

export async function planSuspension(ctx: OperatorContext, target: SuspensionTarget, status: Status): Promise<Plan> {
  const key: Key = target.kind === "user" ? tenantKeys.userProfile(target.id) : tenantKeys.workspace(target.id);
  const item = await get<UserProfileItem | WorkspaceItem>(ctx, key);
  if (!item) throw new OperatorError(`No such ${target.kind} in this table`);

  const lines = [`${target.kind} ${target.id}: ${item.status}`, ...(await related(ctx, target, key))];
  if (item.status === status) return { lines: [...lines, `Already ${status}: nothing to do.`] };

  return {
    lines: [...lines, `Change: ${item.status} -> ${status}. ${EFFECT[target.kind][status]}`],
    apply: async () => {
      try {
        await ctx.doc.send(
          new UpdateCommand({
            TableName: ctx.table,
            Key: key,
            UpdateExpression: "SET #status = :new",
            // Also fails for a deleted item, which an unconditional update would create again.
            ConditionExpression: "#status = :shown",
            ExpressionAttributeNames: { "#status": "status" },
            ExpressionAttributeValues: { ":new": status, ":shown": item.status },
          }),
        );
      } catch (error) {
        if ((error as Error).name !== "ConditionalCheckFailedException") throw error;
        throw new OperatorError(`Nothing written: the ${target.kind} changed meanwhile. Run it again.`);
      }
    },
  };
}
