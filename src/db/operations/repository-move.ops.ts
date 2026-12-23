/**
 * Moves registered repositories to another GitHub App installation.
 *
 * Removing and reinstalling the App creates a new installation, and webhooks
 * are accepted only from the installation a repository is registered under.
 * Without the move, its notifications would stop for good while it still looks
 * active.
 *
 * The caller must hold a verified, unexpired repository listing. Only the
 * installation and what GitHub reported with it change: branch, destination and
 * active state stay as the user set them, so no limit is affected.
 */

import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "../client";
import { tableName, tenantGsiKeys, tenantKeys } from "../table";
import type { WorkspaceContext } from "../../contracts/data-ops";
import type { TenantRepoConfigItem } from "../../types/tenant.types";
import { logger } from "../../utils/logger";
import { sendTransaction, type TxItem } from "../transaction";

/** DynamoDB allows 100 items per transaction; one is the installation check. */
const MOVES_PER_TRANSACTION = 99;

export interface VerifiedRepoRef {
  repoId: string;
  fullName: string;
}

export interface VerifiedSource {
  installationId: string;
  verifiedAt: string;
}

/** Fails the transaction unless the installation is this workspace's and active. */
export const installationCheck = (ctx: WorkspaceContext, installationId: string): TxItem => ({
  ConditionCheck: {
    TableName: tableName(),
    Key: tenantKeys.installation(installationId),
    ConditionExpression: "workspace_id = :ws AND #status = :active",
    ExpressionAttributeNames: { "#status": "status" },
    ExpressionAttributeValues: { ":ws": ctx.workspaceId, ":active": "active" },
  },
});

/** Moves the given repositories, which must all belong to this workspace. */
export async function moveRepos(ctx: WorkspaceContext, source: VerifiedSource, repos: VerifiedRepoRef[]): Promise<void> {
  const now = new Date().toISOString();
  for (let i = 0; i < repos.length; i += MOVES_PER_TRANSACTION) {
    await sendTransaction([
      installationCheck(ctx, source.installationId),
      ...repos.slice(i, i + MOVES_PER_TRANSACTION).map(
        (repo): TxItem => ({
          Update: {
            TableName: tableName(),
            Key: tenantKeys.repo(repo.repoId),
            UpdateExpression:
              "SET installation_id = :inst, github_full_name = :name, github_url = :url, " +
              "ownership_verified_at = :verifiedAt, updated_at = :now",
            ConditionExpression: "workspace_id = :ws",
            ExpressionAttributeValues: {
              ":inst": source.installationId,
              ":name": repo.fullName,
              ":url": `https://github.com/${repo.fullName}`,
              ":verifiedAt": source.verifiedAt,
              ":now": now,
              ":ws": ctx.workspaceId,
            },
          },
        }),
      ),
    ]);
  }
}

/**
 * Moves every repository of this workspace that the listing shows under a
 * different installation than the one it is registered with. Repositories the
 * user does not administer are left alone, as in registration.
 */
export async function moveListedRepos(
  ctx: WorkspaceContext,
  source: VerifiedSource,
  listed: ReadonlyArray<VerifiedRepoRef & { admin: boolean }>,
): Promise<void> {
  const administered = new Map(listed.filter((r) => r.admin).map((r) => [r.repoId, r]));
  const toMove: VerifiedRepoRef[] = [];

  let startKey: Record<string, unknown> | undefined;
  do {
    const out = await ddb.send(
      new QueryCommand({
        TableName: tableName(),
        IndexName: "type-index",
        KeyConditionExpression: "GSI1PK = :gsi",
        ExpressionAttributeValues: { ":gsi": tenantGsiKeys.repos(ctx.workspaceId) },
        ExclusiveStartKey: startKey,
      }),
    );
    for (const item of (out.Items ?? []) as TenantRepoConfigItem[]) {
      const repo = administered.get(item.github_repo_id);
      if (repo && item.workspace_id === ctx.workspaceId && item.installation_id !== source.installationId) toMove.push(repo);
    }
    startKey = out.LastEvaluatedKey;
  } while (startKey);

  if (toMove.length === 0) return;
  await moveRepos(ctx, source, toMove);
  logger.info("Repositories moved to a new installation", {
    workspaceId: ctx.workspaceId,
    installationId: source.installationId,
    count: toMove.length,
  });
}
