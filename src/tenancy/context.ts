/**
 * Workspace context: the proof, required by every workspace-scoped operation,
 * that an active user is an active member of an active workspace.
 *
 * `resolveWorkspaceContext` is the ONLY place a `WorkspaceContext` is created.
 * It reads the membership (`WS#<ws>/MEMBER#<uid>`), the workspace
 * (`WS#<ws>/META`) and the user's profile together with a strongly consistent
 * read, so a removal or suspension takes effect on the very next request.
 * Anything missing, inactive or malformed resolves to `null`; callers answer
 * "not found" so workspace existence is never revealed.
 *
 * A suspended user is refused with `profile_suspended` instead, whichever
 * workspace they ask for: it tells them only about their own account.
 *
 * A failed read throws. Access is still refused, but as a server error: telling
 * members that their workspace does not exist would be wrong and hide an outage.
 */

import { consistentBatchGet } from "../db/batch-get";
import { tenantKeys } from "../db/table";
import { isValidId } from "../contracts/ids";
import { ROLES, roleSatisfies, type Role } from "../contracts/roles";
import { ContractError } from "../contracts/errors";
import type { WorkspaceContext } from "../contracts/data-ops";
import type { UserProfileItem, WorkspaceItem, WorkspaceMemberItem } from "../types/tenant.types";

export async function resolveWorkspaceContext(
  userId: string,
  workspaceId: string,
): Promise<WorkspaceContext | null> {
  if (!isValidId("userId", userId) || !isValidId("workspaceId", workspaceId)) return null;

  const memberKey = tenantKeys.workspaceMember(workspaceId, userId);
  const workspaceKey = tenantKeys.workspace(workspaceId);
  const profileKey = tenantKeys.userProfile(userId);

  const items = await consistentBatchGet([memberKey, workspaceKey, profileKey]);
  const member = items.find((i) => i.SK === memberKey.SK) as WorkspaceMemberItem | undefined;
  const workspace = items.find((i) => i.SK === workspaceKey.SK) as WorkspaceItem | undefined;
  const profile = items.find((i) => i.SK === profileKey.SK) as UserProfileItem | undefined;

  if (profile?.status === "suspended") throw new ContractError("profile_suspended");
  if (!profile || profile.status !== "active" || profile.user_id !== userId) return null;
  if (!member || member.status !== "active" || member.user_id !== userId) return null;
  if (!workspace || workspace.status !== "active" || workspace.workspace_id !== workspaceId) return null;
  if (!(ROLES as readonly string[]).includes(member.role)) return null;

  return { userId, workspaceId, role: member.role } as WorkspaceContext;
}

/**
 * Throws `ContractError("forbidden")` unless the context's role meets
 * `minimum`. Use after `resolveWorkspaceContext` (which already guarantees an
 * active member of an active workspace).
 */
export function requireRole(ctx: WorkspaceContext, minimum: Role): void {
  if (!roleSatisfies(ctx.role, minimum)) throw new ContractError("forbidden");
}
