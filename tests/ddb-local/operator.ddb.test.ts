/**
 * Operator tool against DynamoDB Local. Results are checked through the code
 * that uses them: a suspension through the workspace context and the user's
 * profile, a release by claiming the same things from another workspace, and a
 * deletion by searching the whole table for what is left.
 */

import { randomUUID } from "crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DeleteParametersCommand, DescribeParametersCommand } from "@aws-sdk/client-ssm";
import { DeleteCommand, DynamoDBDocumentClient, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { parseArgs, run, type OperatorClients } from "../../scripts/operator";
import { tenantKeys } from "../../src/db/table";
import { claimInstallation, markInstallationDeleted } from "../../src/db/operations/installation.ops";
import { saveVerifiedListing } from "../../src/db/operations/listing.ops";
import { registerRepo, updateRepo } from "../../src/db/operations/tenant-repository.ops";
import { saveCommit } from "../../src/db/operations/commit.ops";
import { claimDelivery, markDeliveryProcessed } from "../../src/db/operations/delivery.ops";
import { createNotificationRecord } from "../../src/db/operations/notification.ops";
import { createDestination } from "../../src/db/operations/tenant-destination.ops";
import { bootstrapUser, getMe } from "../../src/db/operations/tenancy.ops";
import { resolveWorkspaceContext } from "../../src/tenancy/context";
import { deriveDestinationParamName } from "../../src/secrets/param-names";
import type { EnrichedCommit } from "../../src/types/github.types";
import type { DestinationSecretWriter, WorkspaceContext } from "../../src/contracts";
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
  const paramPrefix = String(process.env.SSM_PARAM_PREFIX);
  /** Names of the stored URLs. Lists one per page, as AWS may, and has no way to read a value. */
  const params = new Set<string>();
  const ssm = {
    send: async (command: unknown) => {
      if (command instanceof DescribeParametersCommand) {
        const [filter] = command.input.ParameterFilters ?? [];
        expect(filter).toMatchObject({ Key: "Path", Option: "Recursive" });
        const names = [...params].filter((name) => name.startsWith(`${filter.Values![0]}/`));
        const at = Number(command.input.NextToken ?? 0);
        return { Parameters: names.slice(at, at + 1).map((Name) => ({ Name })), NextToken: at + 1 < names.length ? String(at + 1) : undefined };
      }
      if (command instanceof DeleteParametersCommand) {
        command.input.Names!.forEach((name) => params.delete(name));
        return {};
      }
      throw new Error("Unexpected SSM call");
    },
  } as unknown as OperatorClients["ssm"];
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
    const written = run({ dynamo: client, ssm }, { ...parseArgs(argv, {}), table: tableName(), paramPrefix }, { print: (l) => lines.push(l), ask });
    return { written: await written, ask, text: lines.join("\n") };
  }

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

  describe("delete", () => {
    const writer: DestinationSecretWriter = {
      put: async (name) => {
        params.add(name);
        return { version: 1 };
      },
    };
    const commit: EnrichedCommit = {
      id: "a".repeat(40),
      message: "private",
      url: "https://github.com/octo/repo/commit/a",
      timestamp: "2026-10-15T00:00:00Z",
      author: { name: "Someone" },
      additions: 1,
      deletions: 0,
      changedFiles: 1,
      allChangedFiles: ["secret-plan.md"],
    } as unknown as EnrichedCommit;

    async function addHistory(ctx: WorkspaceContext, repoId: string, commits = 1) {
      const deliveryId = randomUUID();
      await claimDelivery(deliveryId, repoId, "push");
      await createNotificationRecord(repoId, deliveryId, "discord", randomUUID(), ctx.workspaceId);
      for (let i = 0; i < commits; i++) {
        await saveCommit(repoId, deliveryId, "main", { ...commit, id: i.toString(16).padStart(40, "0") }, ctx.workspaceId);
      }
      await markDeliveryProcessed(deliveryId, {
        workspaceId: ctx.workspaceId,
        summary: { repo_full_name: `octo/repo-${repoId}`, event_type: "push" },
      });
    }

    /** A workspace with one of everything, and more records than one batch can delete. */
    async function customer(commits = 1) {
      const ctx = await newOwner();
      const [gid, repoId] = [ghId(), ghId()];
      const iid = await connect(ctx, gid, [repoId]);
      await createDestination(ctx, { displayName: "team", webhookUrl: VALID_WEBHOOK }, writer);
      await createDestination(ctx, { displayName: "ops", webhookUrl: VALID_WEBHOOK }, writer);
      await addHistory(ctx, repoId, commits);
      return { ctx, gid, iid, repoId };
    }

    const suspend = (ctx: WorkspaceContext) => operator(["suspend", "--workspace", ctx.workspaceId, "--apply"], ctx.workspaceId);
    const remove = (ctx: WorkspaceContext) => operator(["delete", "--workspace", ctx.workspaceId, "--apply"], ctx.workspaceId);
    /** Everything that still mentions the workspace, its owner or its GitHub claims. */
    const traces = async ({ ctx, gid, iid, repoId }: Awaited<ReturnType<typeof customer>>) =>
      (await scanAll()).filter((item) => {
        const text = JSON.stringify(item);
        return (
          !String(item.PK).startsWith("GHLISTING#") &&
          [ctx.workspaceId, ctx.userId, `GHUSER#${gid}`, `INSTALLATION#${iid}`, `REPO#${repoId}`].some((id) => text.includes(id))
        );
      });
    const urlsOf = (ctx: WorkspaceContext) => [...params].filter((name) => name.includes(ctx.workspaceId));
    const urlCount = async () => Number((await itemsWith("SYSTEM#COUNTERS", "SSM_DEST_PARAMS"))[0]?.count ?? 0);

    it("only shows what it would delete until the workspace is suspended", async () => {
      const target = await customer();
      const before = await scanAll();
      const { written, ask, text } = await remove(target.ctx);
      expect(written).toBe(false);
      expect(ask).not.toHaveBeenCalled();
      expect(text).toContain("2 Discord destinations");
      expect(text).toContain("1 deliveries, 2 commit and notification records");
      expect(text).toContain(`repository ${target.repoId}`);
      expect(text).toContain("Suspend this workspace first");
      expect(await scanAll()).toEqual(before);
      expect(urlsOf(target.ctx)).toHaveLength(2);
    });

    it("deletes everything of one customer and nothing of another", async () => {
      const kept = await customer();
      const target = await customer(60);
      const others = await traces(kept);
      const count = await urlCount();

      await suspend(target.ctx);
      expect((await remove(target.ctx)).written).toBe(true);

      expect(await traces(target)).toEqual([]);
      expect(urlsOf(target.ctx)).toEqual([]);
      expect(await urlCount()).toBe(count - 2);
      expect(await traces(kept)).toEqual(others);
      expect(urlsOf(kept.ctx)).toHaveLength(2);

      // The person can sign up again and claim the same things.
      const { created, workspaceId } = await bootstrapUser(target.ctx.userId, "https://tenant.logto.app/oidc");
      expect(created).toBe(true);
      expect(workspaceId).not.toBe(target.ctx.workspaceId);
      const again = (await resolveWorkspaceContext(target.ctx.userId, workspaceId))!;
      await claimInstallation(again, verifiedInstallation({ installationId: target.iid, githubUserId: target.gid }));
    });

    it("finds the history of a released repository, and leaves its next owner's", async () => {
      const target = await customer();
      await operator(["release", "--repository", target.repoId, "--apply"], target.repoId);
      const next = await newOwner();
      await addHistory(next, target.repoId);

      await suspend(target.ctx);
      await remove(target.ctx);
      const left = await itemsWith(`REPO#${target.repoId}`);
      expect(left).toHaveLength(2);
      expect(left.every((item) => item.workspace_id === next.workspaceId)).toBe(true);
    });

    it("deletes a stored URL whose destination was never completed", async () => {
      const target = await customer();
      params.add(deriveDestinationParamName(target.ctx.workspaceId, randomUUID(), paramPrefix));
      await suspend(target.ctx);
      await remove(target.ctx);
      expect(urlsOf(target.ctx)).toEqual([]);
    });

    it("keeps a suspended user's account, so that they cannot sign up again", async () => {
      const target = await customer();
      await operator(["suspend", "--user", target.ctx.userId, "--apply"], target.ctx.userId);
      await suspend(target.ctx);
      expect((await remove(target.ctx)).text).toContain("account kept");
      expect(await traces(target)).toEqual([expect.objectContaining({ SK: "PROFILE", status: "suspended" })]);
      await expect(bootstrapUser(target.ctx.userId, "https://tenant.logto.app/oidc")).rejects.toMatchObject({ code: "profile_suspended" });
    });

    it.each(["DescribeParametersCommand", "DeleteParametersCommand", "BatchWriteCommand", "TransactWriteCommand"])(
      "finishes when run again after a failure at %s",
      async (failing) => {
        const target = await customer(30);
        await suspend(target.ctx);

        // Lets the first call of that kind through, so that the work stops half-way.
        let calls = 0;
        const failSecond = (sender: unknown) => {
          const real = sender as { send: (command: object) => Promise<unknown> };
          const send = real.send.bind(real);
          return jest.spyOn(real, "send").mockImplementation((command) =>
            command.constructor.name === failing && ++calls >= 2 ? Promise.reject(new Error("connection lost")) : send(command),
          );
        };
        const spies = [failSecond(ssm), failSecond(doc), jest.spyOn(DynamoDBDocumentClient, "from").mockReturnValue(doc)];
        await expect(remove(target.ctx)).rejects.toThrow("connection lost");
        spies.forEach((spy) => spy.mockRestore());

        await remove(target.ctx);
        expect(await traces(target)).toEqual([]);
        expect(urlsOf(target.ctx)).toEqual([]);
      },
    );

    it("deletes nothing when the URLs are stored under another prefix", async () => {
      const target = await customer();
      await suspend(target.ctx);
      const before = await scanAll();
      const args = { ...parseArgs(["delete", "--workspace", target.ctx.workspaceId, "--apply"], {}), table: tableName(), paramPrefix: "/syncro/other" };
      await expect(run({ dynamo: client, ssm }, args, { print: () => undefined, ask: async () => target.ctx.workspaceId })).rejects.toThrow(
        "SSM_PARAM_PREFIX",
      );
      expect(await scanAll()).toEqual(before);
    });
  });
});
