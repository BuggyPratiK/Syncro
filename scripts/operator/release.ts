/**
 * Releases what a workspace has claimed on GitHub, so that another workspace
 * can claim it. The claims form a tree, and releasing one includes everything
 * below it:
 *
 *   GitHub account -> its App installations -> their repositories
 *
 * Releasing only the upper part would be useless: the repositories would stay
 * reserved. The new owner still has to prove ownership on GitHub as usual.
 *
 * A workspace may hold more repositories than one transaction can delete, so a
 * release takes several steps. Each step keeps the workspace's counters right,
 * and the item naming the target goes last: after an interruption, running the
 * same command again finishes the job.
 */

import { sendTransaction, type TxItem } from "../../src/db/transaction";
import { cancellationReasons } from "../../src/db/dynamo-errors";
import { tenantGsiKeys, tenantKeys } from "../../src/db/table";
import type { GitHubUserLinkItem, InstallationItem, TenantRepoConfigItem } from "../../src/types/tenant.types";
import { OperatorError, type OperatorContext, type Plan } from "./plan";
import { get, queryIndex } from "./read";

/** DynamoDB allows 100 items per transaction; one is the workspace's counter. */
const REPOS_PER_TRANSACTION = 99;

type ClaimedRepo = Pick<TenantRepoConfigItem, "github_repo_id" | "github_full_name" | "workspace_id" | "installation_id" | "is_active">;

const REPO_ATTRIBUTES = ["github_repo_id", "github_full_name", "workspace_id", "installation_id", "is_active"];

async function write(ctx: OperatorContext, items: TxItem[]): Promise<void> {
  try {
    await sendTransaction(items, ctx.doc);
  } catch (error) {
    if (!cancellationReasons(error).some((r) => r.code === "ConditionalCheckFailed")) throw error;
    throw new OperatorError("Stopped: the workspace changed meanwhile. Run it again to see and release what is left.");
  }
}

const listRepos = (ctx: OperatorContext, workspaceId: string) => queryIndex<ClaimedRepo>(ctx, tenantGsiKeys.repos(workspaceId));
const listInstallations = (ctx: OperatorContext, workspaceId: string) =>
  queryIndex<InstallationItem>(ctx, tenantGsiKeys.installations(workspaceId));

/** Releases repositories of one workspace and frees the places the active ones used. */
async function releaseRepos(ctx: OperatorContext, workspaceId: string, repos: ClaimedRepo[]): Promise<void> {
  for (let i = 0; i < repos.length; i += REPOS_PER_TRANSACTION) {
    const batch = repos.slice(i, i + REPOS_PER_TRANSACTION);
    const active = batch.filter((r) => r.is_active).length;
    const items: TxItem[] = batch.map((repo) => ({
      Delete: {
        TableName: ctx.table,
        Key: tenantKeys.repo(repo.github_repo_id),
        ConditionExpression: "workspace_id = :ws AND installation_id = :inst AND is_active = :active",
        ExpressionAttributeValues: { ":ws": workspaceId, ":inst": repo.installation_id, ":active": repo.is_active },
      },
    }));
    if (active > 0) {
      items.push({
        Update: {
          TableName: ctx.table,
          Key: tenantKeys.workspace(workspaceId),
          UpdateExpression: "ADD active_repo_count :minus",
          ConditionExpression: "active_repo_count >= :active",
          ExpressionAttributeValues: { ":minus": -active, ":active": active },
        },
      });
    }
    await write(ctx, items);
  }
}

/** Releases installations of one workspace, with those of its repositories that `includes` accepts. */
async function releaseInstallations(
  ctx: OperatorContext,
  workspaceId: string,
  installations: InstallationItem[],
  includes: (repo: ClaimedRepo) => boolean,
): Promise<void> {
  // Marked first, because no repository can be registered under a deleted installation.
  for (const { installation_id: id } of installations.filter((i) => i.status !== "deleted")) {
    await write(ctx, [
      {
        Update: {
          TableName: ctx.table,
          Key: tenantKeys.installation(id),
          UpdateExpression: "SET #status = :deleted, updated_at = :now",
          ConditionExpression: "workspace_id = :ws AND #status <> :deleted",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: { ":deleted": "deleted", ":ws": workspaceId, ":now": new Date().toISOString() },
        },
      },
      {
        Update: {
          TableName: ctx.table,
          Key: tenantKeys.workspace(workspaceId),
          UpdateExpression: "ADD installation_count :minusOne",
          ConditionExpression: "installation_count >= :one",
          ExpressionAttributeValues: { ":minusOne": -1, ":one": 1 },
        },
      },
    ]);
  }

  // Listed again: some may have been added since the plan was shown.
  await releaseRepos(ctx, workspaceId, (await listRepos(ctx, workspaceId)).filter(includes));

  for (const { installation_id: id } of installations) {
    await write(ctx, [
      {
        Delete: {
          TableName: ctx.table,
          Key: tenantKeys.installation(id),
          ConditionExpression: "workspace_id = :ws AND #status = :deleted",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: { ":ws": workspaceId, ":deleted": "deleted" },
        },
      },
    ]);
  }
}

async function releaseAccount(ctx: OperatorContext, link: GitHubUserLinkItem): Promise<void> {
  const { workspace_id: workspaceId, github_user_id: githubUserId } = link;
  // A workspace has one GitHub account, so all it has claimed belongs to this one.
  await releaseInstallations(ctx, workspaceId, await listInstallations(ctx, workspaceId), () => true);
  await write(ctx, [
    {
      Update: {
        TableName: ctx.table,
        Key: tenantKeys.workspace(workspaceId),
        UpdateExpression: "REMOVE github_user_id",
        // An installation claimed a moment ago would otherwise stay behind without its account.
        ConditionExpression: "github_user_id = :gid AND (attribute_not_exists(installation_count) OR installation_count = :zero)",
        ExpressionAttributeValues: { ":gid": githubUserId, ":zero": 0 },
      },
    },
    {
      Delete: {
        TableName: ctx.table,
        Key: tenantKeys.githubUserLink(githubUserId),
        ConditionExpression: "workspace_id = :ws",
        ExpressionAttributeValues: { ":ws": workspaceId },
      },
    },
  ]);
}

const describeRepo = (r: ClaimedRepo) => `repository ${r.github_repo_id} ${r.github_full_name}: ${r.is_active ? "active" : "paused"}`;

function describeInstallation(installation: InstallationItem, repos: ClaimedRepo[]): string[] {
  return [
    `  installation ${installation.installation_id} on ${installation.account_login}: ${installation.status}`,
    ...repos.filter((r) => r.installation_id === installation.installation_id).map((r) => `    ${describeRepo(r)}`),
  ];
}

const heldBy = (workspaceId: string) => `Held by workspace ${workspaceId}:`;
const EFFECT = "Everything listed is released: the workspace gets no more notifications for it, and any workspace that proves ownership can claim it.";

export async function planRepositoryRelease(ctx: OperatorContext, id: string): Promise<Plan> {
  // Only these attributes: old records without a workspace can hold a webhook URL.
  const repo = await get<ClaimedRepo>(ctx, tenantKeys.repo(id), REPO_ATTRIBUTES);
  if (!repo?.workspace_id) throw new OperatorError("No workspace has registered this repository");
  return {
    lines: [heldBy(repo.workspace_id), `  ${describeRepo(repo)}`, EFFECT],
    apply: () => releaseRepos(ctx, repo.workspace_id, [repo]),
  };
}

export async function planInstallationRelease(ctx: OperatorContext, id: string): Promise<Plan> {
  const installation = await get<InstallationItem>(ctx, tenantKeys.installation(id));
  if (!installation) throw new OperatorError("No workspace has claimed this installation");
  const { workspace_id: workspaceId } = installation;
  return {
    lines: [heldBy(workspaceId), ...describeInstallation(installation, await listRepos(ctx, workspaceId)), EFFECT],
    apply: () => releaseInstallations(ctx, workspaceId, [installation], (repo) => repo.installation_id === id),
  };
}

export async function planAccountRelease(ctx: OperatorContext, id: string): Promise<Plan> {
  const link = await get<GitHubUserLinkItem>(ctx, tenantKeys.githubUserLink(id));
  if (!link) throw new OperatorError("This GitHub account is not linked to a workspace");
  const [installations, repos] = await Promise.all([listInstallations(ctx, link.workspace_id), listRepos(ctx, link.workspace_id)]);
  const known = new Set(installations.map((i) => i.installation_id));
  return {
    lines: [
      heldBy(link.workspace_id),
      `  GitHub account ${id}`,
      ...installations.flatMap((i) => describeInstallation(i, repos)),
      // Registered under an installation that was released or replaced before.
      ...repos.filter((r) => !known.has(r.installation_id)).map((r) => `  ${describeRepo(r)}`),
      EFFECT,
    ],
    apply: () => releaseAccount(ctx, link),
  };
}
