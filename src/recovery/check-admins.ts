/**
 * Daily check that whoever connected a GitHub organization still administers it.
 *
 * Ownership is proven once, when an installation is claimed. Without this check,
 * an administrator who leaves the organization would keep receiving its private
 * activity. The installation is paused when GitHub says the person is no longer
 * an active administrator, and resumed when GitHub says they are one again.
 *
 * Only a clear answer changes anything. An error, a missing permission or an
 * unexpected response leaves the installation as it is until the next check, so
 * a GitHub outage can never stop everyone's notifications.
 *
 * Personal installations are not checked: the account is the person.
 */

import { z } from "zod";
import { RELAY } from "../contracts/constants";
import { changeInstallationStatus, readInstallation } from "../db/operations/installation.ops";
import type { Deadline } from "../utils/deadline";
import { logger } from "../utils/logger";

export type GitHubRequest = (route: string, options: Record<string, unknown>) => Promise<{ data: unknown }>;

export interface AdminCheckGitHub {
  /** Requests signed as the App itself. */
  asApp: GitHubRequest;
  /** Requests with the access of one installation. */
  asInstallation: (installationId: number) => Promise<GitHubRequest>;
}

export interface AdminCheckResult {
  checked: number;
  paused: number;
  resumed: number;
  /** Installations GitHub gave no clear answer for. */
  failed: number;
}

const PER_PAGE = 100;
/** Time one more installation may take: a token and two requests, plus the database. */
const RUN_RESERVE_MS = 4 * RELAY.githubRequestTimeoutMs + RELAY.deadlineSafetyReserveMs;

const id = z.number().int().positive();
const installationsSchema = z.array(
  z.object({
    id,
    target_type: z.string(),
    suspended_at: z.string().nullish(),
    account: z.object({ id, login: z.string().min(1).optional() }).nullable(),
  }),
);
type AppInstallation = z.output<typeof installationsSchema>[number];

const userSchema = z.object({ id, login: z.string().min(1) });
const membershipSchema = z.object({
  state: z.string(),
  role: z.string(),
  user: z.object({ id }),
  organization: z.object({ id }),
});

const timeLimit = () => ({ signal: AbortSignal.timeout(RELAY.githubRequestTimeoutMs) });

/** The response body, or `undefined` when GitHub answers 404. Any other failure is thrown. */
async function getOrMissing(request: GitHubRequest, route: string, options: Record<string, unknown>): Promise<unknown> {
  try {
    return (await request(route, { ...options, request: timeLimit() })).data;
  } catch (error) {
    if ((error as { status?: number }).status === 404) return undefined;
    throw error;
  }
}

async function isActiveAdmin(
  request: GitHubRequest,
  org: { id: number; login: string },
  githubUserId: number,
): Promise<boolean> {
  // Logins can change hands, so the current one is looked up by the permanent ID every time.
  const userData = await getOrMissing(request, "GET /user/{account_id}", { account_id: githubUserId });
  if (userData === undefined) return false;
  const user = userSchema.parse(userData);

  const data = await getOrMissing(request, "GET /orgs/{org}/memberships/{username}", {
    org: org.login,
    username: user.login,
  });
  if (data === undefined) return false;
  const membership = membershipSchema.parse(data);
  if (user.id !== githubUserId || membership.user.id !== githubUserId || membership.organization.id !== org.id) {
    throw new Error("GitHub answered for a different user or organization");
  }
  return membership.state === "active" && membership.role === "admin";
}

async function listOrganizationInstallations(asApp: GitHubRequest): Promise<AppInstallation[]> {
  const found: AppInstallation[] = [];
  for (let page = 1; ; page++) {
    const response = await asApp("GET /app/installations", { per_page: PER_PAGE, page, request: timeLimit() });
    const installations = installationsSchema.parse(response.data);
    // A suspended installation gives the App no access, so nothing can be checked (or sent).
    found.push(...installations.filter((i) => i.target_type === "Organization" && !i.suspended_at));
    if (installations.length < PER_PAGE) return found;
  }
}

function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** One check of all organizations. Throws if the list cannot be read or no installation could be checked. */
export async function checkInstallationAdmins(github: AdminCheckGitHub, deadline?: Deadline): Promise<AdminCheckResult> {
  const result: AdminCheckResult = { checked: 0, paused: 0, resumed: 0, failed: 0 };
  // In random order, so that a run that ends early does not always miss the same ones.
  const installations = shuffle(await listOrganizationInstallations(github.asApp));

  for (const [index, installation] of installations.entries()) {
    if (deadline && deadline.remainingMs() < RUN_RESERVE_MS) {
      logger.warn("Not enough time to check every installation", { left: installations.length - index });
      break;
    }
    const installationId = String(installation.id);
    try {
      const claimed = await readInstallation(installationId);
      if (!claimed || claimed.status === "deleted") continue;
      if (!installation.account?.login) throw new Error("GitHub named no organization");

      const request = await github.asInstallation(installation.id);
      const admin = await isActiveAdmin(
        request,
        { id: installation.account.id, login: installation.account.login },
        Number(claimed.claimed_by_github_user_id),
      );
      result.checked++;

      const status = admin ? "active" : "paused";
      if (claimed.status === status || !(await changeInstallationStatus(claimed, status))) continue;
      if (admin) result.resumed++;
      else result.paused++;
      logger.warn(admin ? "Installation resumed" : "Installation paused: its owner no longer administers the organization", {
        installationId,
        workspaceId: claimed.workspace_id,
      });
    } catch (error) {
      result.failed++;
      logger.warn("Installation admin check failed; nothing changed", {
        installationId,
        status: (error as { status?: number }).status,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (result.failed > 0 && result.checked === 0) throw new Error("No installation could be checked");
  return result;
}
