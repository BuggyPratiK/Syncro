/**
 * Conflicting transactions against DynamoDB Local, which never reports a
 * conflict by itself: the client is made to answer as AWS does when another
 * request is changing one of the same items.
 */

import { GetCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { getDdbDocClient } from "../../src/db/client";
import { claimInstallation } from "../../src/db/operations/installation.ops";
import { saveVerifiedListing } from "../../src/db/operations/listing.ops";
import { createDestination, updateDestination } from "../../src/db/operations/tenant-destination.ops";
import { registerRepo, updateRepo } from "../../src/db/operations/tenant-repository.ops";
import { sendTransaction } from "../../src/db/transaction";
import type { WorkspaceContext } from "../../src/contracts";
import { VALID_WEBHOOK, fakeWriter, ghId, newOwner, openSignups, verifiedInstallation, verifiedListing } from "./fixtures";
import { tableName, useTestTable } from "./harness";

useTestTable();
beforeAll(openSignups);
afterEach(() => jest.restoreAllMocks());

function awsError(name: string, reasons?: string[]): Error {
  return Object.assign(new Error(name), { name, CancellationReasons: reasons?.map((Code) => ({ Code })) });
}
const conflict = () => awsError("TransactionCanceledException", ["None", "TransactionConflict"]);

/** Makes the next transactions fail with `errors`, in order; `applied` ones take effect first. */
function failTransactions(errors: Error[], { applied = false } = {}): TransactWriteCommand[] {
  jest.restoreAllMocks(); // never wrap an earlier replacement
  const client = getDdbDocClient();
  const send = client.send.bind(client) as (command: unknown) => Promise<unknown>;
  const sent: TransactWriteCommand[] = [];
  jest.spyOn(client, "send").mockImplementation((async (command: unknown) => {
    if (!(command instanceof TransactWriteCommand)) return send(command);
    sent.push(command);
    const error = errors.shift();
    if (!error) return send(command);
    if (applied) await send(command);
    throw error;
  }) as never);
  return sent;
}

async function workspaceItem(ctx: WorkspaceContext): Promise<Record<string, unknown> | undefined> {
  const out = await getDdbDocClient().send(
    new GetCommand({ TableName: tableName(), Key: { PK: `WS#${ctx.workspaceId}`, SK: "META" }, ConsistentRead: true }),
  );
  return out.Item;
}

describe("dashboard writes that conflict with another request", () => {
  it("succeed on the next attempt and are counted once", async () => {
    const ctx = await newOwner();
    const [gid, iid, repoId] = [ghId(), ghId(), ghId()];
    await claimInstallation(ctx, verifiedInstallation({ installationId: iid, githubUserId: gid }));
    const { listingId } = await saveVerifiedListing(ctx, verifiedListing({ installationId: iid, githubUserId: gid, repos: [{ repoId }] }));

    failTransactions([conflict()]);
    const dest = await createDestination(ctx, { displayName: "A", webhookUrl: VALID_WEBHOOK }, fakeWriter());
    failTransactions([conflict()]);
    await expect(updateDestination(ctx, dest.destinationId, { displayName: "B" })).resolves.toMatchObject({ displayName: "B" });
    failTransactions([conflict()]);
    await expect(registerRepo(ctx, { listingId, repoId })).resolves.toMatchObject({ isActive: true });
    expect(await workspaceItem(ctx)).toMatchObject({ active_destination_count: 1, destination_count: 1, active_repo_count: 1 });
    failTransactions([conflict()]);
    await expect(updateRepo(ctx, repoId, { isActive: false })).resolves.toMatchObject({ isActive: false });
    expect(await workspaceItem(ctx)).toMatchObject({ active_repo_count: 0 });
  });

  it("still undo a failed destination when the undo itself conflicts", async () => {
    const ctx = await newOwner();
    const writer = fakeWriter({ failWith: "secret_unavailable" });
    const put = writer.put.bind(writer);
    writer.put = (...args) => {
      failTransactions([conflict()]);
      return put(...args);
    };
    await expect(createDestination(ctx, { displayName: "A", webhookUrl: VALID_WEBHOOK }, writer)).rejects.toMatchObject({
      code: "secret_unavailable",
    });
    expect(await workspaceItem(ctx)).toMatchObject({ active_destination_count: 0, destination_count: 0 });
  });
});

describe("sendTransaction", () => {
  const increment = (id: string) => [
    {
      Update: {
        TableName: tableName(),
        Key: { PK: id, SK: "COUNTER" },
        UpdateExpression: "ADD #n :one",
        ExpressionAttributeNames: { "#n": "count" },
        ExpressionAttributeValues: { ":one": 1 },
      },
    },
  ];
  const count = async (id: string) =>
    (await getDdbDocClient().send(new GetCommand({ TableName: tableName(), Key: { PK: id, SK: "COUNTER" }, ConsistentRead: true }))).Item?.count;

  it("does not apply the changes twice when only the reply was lost", async () => {
    const sent = failTransactions([awsError("InternalServerError")], { applied: true });
    await sendTransaction(increment("TEST#lost-reply"));
    expect(sent).toHaveLength(2);
    expect(await count("TEST#lost-reply")).toBe(1);
  });

  it("gives up after three attempts", async () => {
    const sent = failTransactions([conflict(), conflict(), conflict(), conflict()]);
    await expect(sendTransaction(increment("TEST#busy"))).rejects.toMatchObject({ name: "TransactionCanceledException" });
    expect(sent).toHaveLength(3);
  });

  it.each([
    ["a failed condition", awsError("TransactionCanceledException", ["ConditionalCheckFailed", "None"])],
    ["a failed condition together with a conflict", awsError("TransactionCanceledException", ["ConditionalCheckFailed", "TransactionConflict"])],
    ["an invalid request", awsError("ValidationException")],
  ])("does not retry %s", async (_label, error) => {
    const sent = failTransactions([error]);
    await expect(sendTransaction(increment("TEST#refused"))).rejects.toBe(error);
    expect(sent).toHaveLength(1);
  });
});
