/**
 * Daily administrator check against DynamoDB Local with a fake GitHub: only a
 * clear answer pauses or resumes an organization, and a pause really stops
 * webhooks from being accepted.
 */

import { claimInstallation, getInstallation, markInstallationDeleted } from "../../src/db/operations/installation.ops";
import { saveVerifiedListing } from "../../src/db/operations/listing.ops";
import { registerRepo } from "../../src/db/operations/tenant-repository.ops";
import { checkInstallationAdmins, type AdminCheckGitHub } from "../../src/recovery/check-admins";
import { resolveWebhookTarget } from "../../src/webhooks/resolve-target";
import type { WorkspaceContext } from "../../src/contracts";
import { ghId, newOwner, openSignups, verifiedInstallation, verifiedListing } from "./fixtures";
import { scanAll, useTestTable } from "./harness";

useTestTable();
beforeAll(openSignups);

const ORG_ID = 4242; // the account ID the fixtures give organizations

interface Org {
  ctx: WorkspaceContext;
  installationId: string;
  githubUserId: string;
  repoId: string;
}

async function connectedOrg(): Promise<Org> {
  const ctx = await newOwner();
  const [installationId, githubUserId, repoId] = [ghId(), ghId(), ghId()];
  await claimInstallation(ctx, verifiedInstallation({ installationId, githubUserId, accountType: "Organization" }));
  const { listingId } = await saveVerifiedListing(ctx, verifiedListing({ installationId, githubUserId, repos: [{ repoId }] }));
  await registerRepo(ctx, { listingId, repoId });
  return { ctx, installationId, githubUserId, repoId };
}

type Answer = Record<string, unknown> | number; // a response body, or an HTTP error status
const respond = (answer: Answer) => {
  if (typeof answer === "number") throw Object.assign(new Error(`HTTP ${answer}`), { status: answer });
  return { data: answer };
};

/** GitHub as seen by the check. By default the person is still an active administrator. */
function github(orgs: Org[], answers: { user?: Answer; membership?: Answer; installation?: Record<string, unknown> } = {}) {
  const tokensFor: number[] = [];
  const api: AdminCheckGitHub = {
    asApp: async (route) => {
      expect(route).toBe("GET /app/installations");
      return {
        data: orgs.map((o) => ({
          id: Number(o.installationId),
          target_type: "Organization",
          suspended_at: null,
          account: { id: ORG_ID, login: "acme" },
          ...answers.installation,
        })),
      };
    },
    asInstallation: async (installationId) => {
      tokensFor.push(installationId);
      const org = orgs.find((o) => o.installationId === String(installationId))!;
      const user = { id: Number(org.githubUserId) };
      return async (route, options) => {
        if (route === "GET /user/{account_id}") {
          expect(options.account_id).toBe(user.id);
          return respond(answers.user ?? { ...user, login: "current-login" });
        }
        expect(route).toBe("GET /orgs/{org}/memberships/{username}");
        expect(options).toMatchObject({ org: "acme", username: "current-login" });
        return respond(membership(org, answers.membership));
      };
    },
  };
  return { api, tokensFor };
}

const membership = (org: Org, override: Answer = {}): Answer =>
  typeof override === "number"
    ? override
    : { state: "active", role: "admin", user: { id: Number(org.githubUserId) }, organization: { id: ORG_ID }, ...override };

const statusOf = async (o: Org) => (await getInstallation(o.ctx, o.installationId))?.status;
const resolve = (o: Org) => resolveWebhookTarget(o.repoId, Number(o.installationId));

beforeEach(() => {
  jest.spyOn(console, "log").mockImplementation(() => undefined);
});

describe("daily administrator check", () => {
  it.each<[string, Parameters<typeof github>[1]]>([
    ["left the organization", { membership: 404 }],
    ["is only a member now", { membership: { role: "member" } }],
    ["has not accepted a new invitation", { membership: { state: "pending" } }],
    ["deleted their GitHub account", { user: 404 }],
  ])("pauses the installation when its owner %s, and webhooks are refused", async (_label, answers) => {
    const org = await connectedOrg();
    expect(await resolve(org)).toMatchObject({ ok: true });

    await expect(checkInstallationAdmins(github([org], answers).api)).resolves.toEqual({ checked: 1, paused: 1, resumed: 0, failed: 0 });

    expect(await statusOf(org)).toBe("paused");
    expect(await resolve(org)).toEqual({ ok: false, reason: "installation_not_active" });
  });

  it("changes nothing while the owner is an administrator, and resumes once they are one again", async () => {
    const org = await connectedOrg();
    const before = await scanAll();
    await expect(checkInstallationAdmins(github([org]).api)).resolves.toEqual({ checked: 1, paused: 0, resumed: 0, failed: 0 });
    expect(await scanAll()).toEqual(before);

    await checkInstallationAdmins(github([org], { membership: 404 }).api);
    await expect(checkInstallationAdmins(github([org]).api)).resolves.toEqual({ checked: 1, paused: 0, resumed: 1, failed: 0 });
    expect(await resolve(org)).toMatchObject({ ok: true });
  });

  it.each<[string, Parameters<typeof github>[1]]>([
    ["is unavailable", { membership: 503 }],
    ["refuses the request", { membership: 403 }],
    ["answers for another organization", { membership: { organization: { id: 1 } } }],
    ["answers for another user", { membership: { user: { id: 1 } } }],
    ["sends something unexpected", { user: { unexpected: true } }],
  ])("changes nothing and fails the run when GitHub %s", async (_label, answers) => {
    const org = await connectedOrg();
    await expect(checkInstallationAdmins(github([org], answers).api)).rejects.toThrow("No installation could be checked");
    expect(await statusOf(org)).toBe("active");
  });

  it("one unclear answer does not stop the other checks", async () => {
    const [gone, unclear] = [await connectedOrg(), await connectedOrg()];
    const gh = github([gone, unclear], { membership: 404 });
    const api: AdminCheckGitHub = {
      ...gh.api,
      asInstallation: async (id) => {
        if (String(id) === unclear.installationId) throw new Error("no token");
        return gh.api.asInstallation(id);
      },
    };
    await expect(checkInstallationAdmins(api)).resolves.toEqual({ checked: 1, paused: 1, resumed: 0, failed: 1 });
    expect(await statusOf(unclear)).toBe("active");
  });

  it("asks GitHub nothing about installations that are personal, suspended, unclaimed or removed", async () => {
    const org = await connectedOrg();
    const removed = await connectedOrg();
    await markInstallationDeleted(removed.installationId);
    const unclaimed = { ...org, installationId: ghId() };

    for (const gh of [
      github([org], { installation: { target_type: "User" } }),
      github([org], { installation: { suspended_at: "2026-12-01T00:00:00Z" } }),
      github([unclaimed, removed]),
    ]) {
      await expect(checkInstallationAdmins(gh.api)).resolves.toMatchObject({ checked: 0, failed: 0 });
      expect(gh.tokensFor).toEqual([]);
    }
  });

  it("stops in time", async () => {
    const org = await connectedOrg();
    const gh = github([org]);
    await checkInstallationAdmins(gh.api, { remainingMs: () => 1000 });
    expect(gh.tokensFor).toEqual([]);
  });
});
