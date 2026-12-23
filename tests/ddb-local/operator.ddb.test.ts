/**
 * Operator tool against DynamoDB Local. Results are checked through the code
 * that uses them: a suspension through the workspace context and the user's
 * profile, a release by claiming the same things from another workspace.
 */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { parseArgs, run } from "../../scripts/operator";
import { tenantKeys } from "../../src/db/table";
import { claimInstallation, markInstallationDeleted } from "../../src/db/operations/installation.ops";
import { saveVerifiedListing } from "../../src/db/operations/listing.ops";
import { registerRepo, updateRepo } from "../../src/db/operations/tenant-repository.ops";
import { getMe } from "../../src/db/operations/tenancy.ops";
import { resolveWorkspaceContext } from "../../src/tenancy/context";
import type { WorkspaceContext } from "../../src/contracts";
import { VALID_WEBHOOK, ghId, newOwner, openSignups, verifiedInstallation, verifiedListing } from "./fixtures";
import { itemsWith, scanAll, tableName, testDocClient, useTestTable } from "./harness";

useTestTable();

describe("operator", () => {
  const doc = testDocClient();
  const client = new DynamoDBClient({
    endpoint: process.env.DYNAMODB_ENDPOINT,
    region: "ap-southeast-2",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  });
  let owner: WorkspaceContext;

  beforeAll(openSignups);
  beforeEach(async () => {
    owner = await newOwner();
  });
  afterAll(() => {
    doc.destroy();
    client.destroy();
  });

  /** Runs the tool; `answer` is what the operator types when asked. */
  async function operator(argv: string[], answer?: string, beforeAnswer?: () => Promise<unknown>) {
    const lines: string[] = [];
    const ask = jest.fn(async () => {
      await beforeAnswer?.();
      return answer;
    });
    const written = run(client, { ...parseArgs(argv, {}), table: tableName() }, { print: (l) => lines.push(l), ask });
    return { written: await written, ask, text: lines.join("\n") };
  }

  describe("suspend and unsuspend", () => {
    it("a dry run names the account, the target and its members, and writes nothing", async () => {
      const before = await scanAll();
      const result = await operator(["suspend", "--workspace", owner.workspaceId]);

      expect(result.written).toBe(false);
      expect(result.ask).not.toHaveBeenCalled();
      expect(result.text).toContain("AWS account 000000000000, region ddblocal");
      expect(result.text).toContain(`workspace ${owner.workspaceId}: active`);
      expect(result.text).toContain(`owner ${owner.userId}: active`);
      expect(result.text).toContain("Dry run: nothing written");
      expect(await scanAll()).toEqual(before);
    });

    it("suspends and restores a workspace without touching its owner's account", async () => {
      const id = owner.workspaceId;
      expect((await operator(["suspend", "--workspace", id, "--apply"], id)).written).toBe(true);
      expect(await resolveWorkspaceContext(owner.userId, id)).toBeNull();
      expect(await getMe(owner.userId)).toMatchObject({ profile: { status: "active" }, workspaces: [] });

      expect((await operator(["unsuspend", "--workspace", id, "--apply"], id)).written).toBe(true);
      expect(await resolveWorkspaceContext(owner.userId, id)).toEqual(owner);
    });

    it("suspends and restores a user, and says that their workspace keeps sending", async () => {
      const id = owner.userId;
      const suspended = await operator(["suspend", "--user", id, "--apply"], id);
      expect(suspended.written).toBe(true);
      expect(suspended.text).toContain(`workspace ${owner.workspaceId}: active`);
      expect(suspended.text).toContain("keep sending");
      await expect(resolveWorkspaceContext(id, owner.workspaceId)).rejects.toMatchObject({ code: "profile_suspended" });

      expect((await operator(["unsuspend", "--user", id, "--apply"], id)).written).toBe(true);
      expect(await resolveWorkspaceContext(id, owner.workspaceId)).toEqual(owner);
    });

    it.each([
      ["a different ID", "ws_11111111-1111-4111-8111-111111111111"],
      ["yes", "yes"],
      ["nothing", ""],
      ["no terminal", undefined],
    ])("writes nothing when the confirmation is %s", async (_name, answer) => {
      const before = await scanAll();
      await expect(operator(["suspend", "--workspace", owner.workspaceId, "--apply"], answer)).rejects.toThrow("Nothing written");
      expect(await scanAll()).toEqual(before);
    });

    it("does not ask when there is nothing to change", async () => {
      const result = await operator(["unsuspend", "--user", owner.userId, "--apply"], owner.userId);
      expect(result).toMatchObject({ written: false, text: expect.stringContaining("Already active") });
      expect(result.ask).not.toHaveBeenCalled();
    });

    it("refuses an unknown target", async () => {
      await expect(
        operator(["suspend", "--workspace", "ws_11111111-1111-4111-8111-111111111111"]),
      ).rejects.toThrow("No such workspace");
    });

    it("writes nothing when the target was deleted or changed while the operator was typing", async () => {
      const id = owner.workspaceId;
      const Key = tenantKeys.workspace(id);
      const change = () =>
        doc.send(
          new UpdateCommand({
            TableName: tableName(),
            Key,
            UpdateExpression: "SET #s = :s",
            ExpressionAttributeNames: { "#s": "status" },
            ExpressionAttributeValues: { ":s": "suspended" },
          }),
        );
      await expect(operator(["suspend", "--workspace", id, "--apply"], id, change)).rejects.toThrow("changed meanwhile");

      const remove = () => doc.send(new DeleteCommand({ TableName: tableName(), Key }));
      await expect(operator(["unsuspend", "--workspace", id, "--apply"], id, remove)).rejects.toThrow("changed meanwhile");
      expect((await scanAll()).filter((i) => i.PK === Key.PK && i.SK === Key.SK)).toEqual([]);
    });
  });

  describe("release", () => {
    /** Claims one installation and registers `repos` under it; `paused` ones are then deactivated. */
    async function connect(ctx: WorkspaceContext, gid: string, repos: string[], paused: string[] = []) {
      const iid = ghId();
      await claimInstallation(ctx, verifiedInstallation({ installationId: iid, githubUserId: gid }));
      await register(ctx, gid, iid, repos);
      for (const repoId of paused) await updateRepo(ctx, repoId, { isActive: false });
      return iid;
    }
    async function register(ctx: WorkspaceContext, gid: string, iid: string, repos: string[]) {
      const { listingId } = await saveVerifiedListing(
        ctx,
        verifiedListing({ installationId: iid, githubUserId: gid, repos: repos.map((repoId) => ({ repoId })) }),
      );
      for (const repoId of repos) await registerRepo(ctx, { repoId, listingId });
    }
    const workspace = async (ctx: WorkspaceContext) => (await itemsWith(`WS#${ctx.workspaceId}`, "META"))[0];

    it("shows everything an account holds and writes nothing without --apply", async () => {
      const [gid, a, b] = [ghId(), ghId(), ghId()];
      const iid = await connect(owner, gid, [a, b], [b]);
      const before = await scanAll();

      const { text, written } = await operator(["release", "--github-account", gid]);
      expect(written).toBe(false);
      expect(text).toContain(`Held by workspace ${owner.workspaceId}`);
      expect(text).toContain(`installation ${iid} on octo: active`);
      expect(text).toContain(`repository ${a} octo/repo-${a}: active`);
      expect(text).toContain(`repository ${b} octo/repo-${b}: paused`);
      expect(await scanAll()).toEqual(before);
    });

    it("releases an account with all it holds, so that another workspace can claim the same", async () => {
      const [gid, a, b, c] = [ghId(), ghId(), ghId(), ghId()];
      const first = await connect(owner, gid, [a, b], [b]);
      await connect(owner, gid, [c]);
      const next = await newOwner();
      const claim = () => claimInstallation(next, verifiedInstallation({ installationId: first, githubUserId: gid }));
      await expect(claim()).rejects.toMatchObject({ code: "github_identity_in_use" });

      await operator(["release", "--github-account", gid, "--apply"], gid);
      expect(await workspace(owner)).toMatchObject({ installation_count: 0, active_repo_count: 0 });
      expect(await workspace(owner)).not.toHaveProperty("github_user_id");

      await claim();
      await register(next, gid, first, [a, b, c]);
      expect(await workspace(next)).toMatchObject({ github_user_id: gid, installation_count: 1, active_repo_count: 3 });

      // The first workspace can start again with another account.
      await connect(owner, ghId(), [ghId()]);
      expect(await workspace(owner)).toMatchObject({ installation_count: 1, active_repo_count: 1 });
    });

    it("releases one installation and leaves the workspace's other one alone", async () => {
      const [gid, a, b] = [ghId(), ghId(), ghId()];
      const released = await connect(owner, gid, [a]);
      const kept = await connect(owner, gid, [b]);

      await operator(["release", "--installation", released, "--apply"], released);
      expect(await itemsWith(`INSTALLATION#${released}`)).toEqual([]);
      expect(await itemsWith(`REPO#${a}`)).toEqual([]);
      expect((await itemsWith(`INSTALLATION#${kept}`))[0]).toMatchObject({ status: "active" });
      expect((await itemsWith(`REPO#${b}`))[0]).toMatchObject({ is_active: true });
      expect(await workspace(owner)).toMatchObject({ github_user_id: gid, installation_count: 1, active_repo_count: 1 });
    });

    it("does not lower the count twice for an App that was already removed on GitHub", async () => {
      const gid = ghId();
      const removed = await connect(owner, gid, [ghId()]);
      await connect(owner, gid, []);
      await markInstallationDeleted(removed);

      await operator(["release", "--installation", removed, "--apply"], removed);
      expect(await itemsWith(`INSTALLATION#${removed}`)).toEqual([]);
      expect(await workspace(owner)).toMatchObject({ installation_count: 1, active_repo_count: 0 });
    });

    it("releases one repository, active or paused, and frees a place only for an active one", async () => {
      const [gid, a, b, c] = [ghId(), ghId(), ghId(), ghId()];
      await connect(owner, gid, [a, b, c], [b]);

      await operator(["release", "--repository", b, "--apply"], b);
      expect(await workspace(owner)).toMatchObject({ active_repo_count: 2 });
      await operator(["release", "--repository", a, "--apply"], a);
      expect(await workspace(owner)).toMatchObject({ active_repo_count: 1 });
      expect(await itemsWith(`REPO#${a}`)).toEqual([]);
      expect(await itemsWith(`REPO#${b}`)).toEqual([]);
      expect(await itemsWith(`REPO#${c}`)).toHaveLength(1);
    });

    it("finishes an interrupted release, including more repositories than fit in one transaction", async () => {
      const gid = ghId();
      const iid = await connect(owner, gid, [ghId()]);
      const [template] = (await itemsWith("REPO#")).filter((i) => i.workspace_id === owner.workspaceId);
      const paused = Array.from({ length: 120 }, () => ghId());
      for (const id of paused) {
        await doc.send(
          new PutCommand({ TableName: tableName(), Item: { ...template, PK: `REPO#${id}`, github_repo_id: id, is_active: false } }),
        );
      }
      const set = (key: { PK: string; SK: string }, attribute: string, value: unknown) =>
        doc.send(
          new UpdateCommand({
            TableName: tableName(),
            Key: key,
            UpdateExpression: "SET #a = :v",
            ExpressionAttributeNames: { "#a": attribute },
            ExpressionAttributeValues: { ":v": value },
          }),
        );
      const setActiveCount = (count: number) => set(tenantKeys.workspace(owner.workspaceId), "active_repo_count", count);
      // One repository is left over from an installation that is long gone.
      await set({ PK: String(template.PK), SK: String(template.SK) }, "installation_id", ghId());

      // A count that is too low stops the run after the installation was marked.
      await setActiveCount(0);
      await expect(operator(["release", "--github-account", gid, "--apply"], gid)).rejects.toThrow("Run it again");
      expect((await itemsWith(`INSTALLATION#${iid}`))[0]).toMatchObject({ status: "deleted" });
      expect(await itemsWith(`GHUSER#${gid}`)).toHaveLength(1);

      await setActiveCount(1);
      await operator(["release", "--github-account", gid, "--apply"], gid);
      const left = (await scanAll()).filter((i) => i.workspace_id === owner.workspaceId && /^(REPO|INSTALLATION|GHUSER)#/.test(String(i.PK)));
      expect(left).toEqual([]);
      expect(await workspace(owner)).toMatchObject({ installation_count: 0, active_repo_count: 0 });
    });

    it("refuses what nobody has claimed, and never shows what an old record without a workspace holds", async () => {
      const id = ghId();
      await doc.send(
        new PutCommand({ TableName: tableName(), Item: { ...tenantKeys.repo(id), github_repo_id: id, discord_webhook_url: VALID_WEBHOOK } }),
      );
      const refusal = await operator(["release", "--repository", id]).catch((e: Error) => e.message);
      expect(refusal).toBe("No workspace has registered this repository");
      await expect(operator(["release", "--installation", ghId()])).rejects.toThrow("No workspace has claimed");
      await expect(operator(["release", "--github-account", ghId()])).rejects.toThrow("not linked");
    });
  });
});
