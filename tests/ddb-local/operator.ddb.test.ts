/**
 * Operator tool against DynamoDB Local, checked through the code that enforces
 * a suspension: the workspace context and the user's own profile.
 */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { parseArgs, run } from "../../scripts/operator";
import { tenantKeys } from "../../src/db/table";
import { getMe } from "../../src/db/operations/tenancy.ops";
import { resolveWorkspaceContext } from "../../src/tenancy/context";
import type { WorkspaceContext } from "../../src/contracts";
import { newOwner, openSignups } from "./fixtures";
import { scanAll, tableName, testDocClient, useTestTable } from "./harness";

useTestTable();

describe("operator suspend and unsuspend", () => {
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
