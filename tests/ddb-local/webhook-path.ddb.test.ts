/**
 * The workspace webhook path end to end, against DynamoDB Local: the real
 * Lambda handler, a fake Discord `fetch`, a fake SSM reader for destination
 * URLs, and the mocked GitHub App for enrichment. No AWS or network access.
 */

import { createHmac } from "crypto";
import { APIGatewayProxyEvent, Context } from "aws-lambda";
import { GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { handler } from "../../src/handler";
import { ddb } from "../../src/db/client";
import { setParameterReaderForTests } from "../../src/config/secrets";
import { setDestinationSecretReaderForTests } from "../../src/notifications/engine";
import { claimInstallation, getInstallation } from "../../src/db/operations/installation.ops";
import { saveVerifiedListing } from "../../src/db/operations/listing.ops";
import { registerRepo, updateRepo } from "../../src/db/operations/tenant-repository.ops";
import { createDestination, getDestination, replaceDestinationWebhook, updateDestination } from "../../src/db/operations/tenant-destination.ops";
import {
  DeliveryChildrenIncompleteError,
  getDeliveryChildren,
  listDeliveries,
  setCommitReadLimitsForTests,
} from "../../src/db/operations/history.ops";
import { markDeliveryFailed, markDeliveryProcessed } from "../../src/db/operations/delivery.ops";
import { DestinationSecretError } from "../../src/secrets/destination-secrets";
import { HISTORY_RETENTION_DAYS, WORKSPACE_EVENT_LIMIT, type WorkspaceContext } from "../../src/contracts";
import { VALID_WEBHOOK, fakeWriter, ghId, newOwner, openSignups, verifiedInstallation, verifiedListing } from "./fixtures";
import { scanAll, tableName, useTestTable } from "./harness";

useTestTable();

const SECRET = "ddb-webhook-secret";
const context = { awsRequestId: "ddb-req", getRemainingTimeInMillis: () => 15_000 } as unknown as Context;
const sends: string[] = [];
// Discord's ID of the saved message.
const MESSAGE_ID = "1300000000000000001";
let readerMode: "ok" | "secret_unavailable" = "ok";

/** A workspace with a claimed installation, a destination and one registered repo. */
interface World {
  ctx: WorkspaceContext;
  installationId: string;
  repoId: string;
  destinationId: string;
}

async function world(opts: { withDestination?: boolean } = {}): Promise<World> {
  const ctx = await newOwner();
  const gid = ghId();
  const installationId = ghId();
  const repoId = ghId();
  await claimInstallation(ctx, verifiedInstallation({ installationId, githubUserId: gid }));
  const snap = await saveVerifiedListing(ctx, verifiedListing({ installationId, githubUserId: gid, repos: [{ repoId }] }));
  const dest = await createDestination(ctx, { displayName: "Alerts", webhookUrl: VALID_WEBHOOK }, fakeWriter());
  await registerRepo(ctx, {
    listingId: snap.listingId,
    repoId,
    ...(opts.withDestination === false ? {} : { destinationId: dest.destinationId }),
  });
  return { ctx, installationId, repoId, destinationId: dest.destinationId };
}

function pushBody(w: { repoId: string; installationId: string | number }, extra: Record<string, unknown> = {}): string {
  return JSON.stringify({
    ref: "refs/heads/main",
    before: "0".repeat(40),
    after: "b".repeat(40),
    compare: "https://github.com/acme/r/compare/a...b",
    deleted: false,
    forced: false,
    created: false,
    head_commit: null,
    pusher: { name: "pratik", email: "p@example.com" },
    sender: { login: "pratik", id: 1 },
    repository: { id: Number(w.repoId), full_name: "acme/r", name: "r", owner: { login: "acme", id: 1 }, html_url: "https://github.com/acme/r" },
    installation: { id: Number(w.installationId) },
    commits: [
      {
        id: "b".repeat(40),
        tree_id: "t",
        distinct: true,
        message: "feat: ship it",
        timestamp: "2026-11-15T00:00:00Z",
        url: "https://github.com/acme/r/commit/b",
        author: { name: "P", email: "p@example.com" },
        committer: { name: "P", email: "p@example.com" },
        added: ["a.ts"],
        removed: [],
        modified: [],
      },
    ],
    ...extra,
  });
}

let deliveryCounter = 0;
async function deliver(body: string, deliveryId = `d-${Date.now()}-${++deliveryCounter}`, eventType = "push") {
  const event = {
    httpMethod: "POST",
    path: "/webhooks/github",
    body,
    isBase64Encoded: false,
    headers: {
      "x-hub-signature-256": `sha256=${createHmac("sha256", SECRET).update(body).digest("hex")}`,
      "x-github-event": eventType,
      "x-github-delivery": deliveryId,
    },
  } as unknown as APIGatewayProxyEvent;
  const res = await handler(event, context);
  return { status: res.statusCode, deliveryId };
}

async function delivery(id: string) {
  const out = await ddb.send(new GetCommand({ TableName: tableName(), Key: { PK: `DELIVERY#${id}`, SK: `DELIVERY#${id}` }, ConsistentRead: true }));
  return out.Item as Record<string, unknown> | undefined;
}

/**
 * Lets DynamoDB apply the next request, then drops its reply, so the SDK
 * retries a write that already succeeded.
 */
function loseNextReply(): jest.SpyInstance {
  const { requestHandler } = ddb.config;
  const send = requestHandler.handle.bind(requestHandler);
  return jest.spyOn(requestHandler, "handle").mockImplementationOnce(async (request, options) => {
    await send(request, options);
    throw Object.assign(new Error("reply lost"), { name: "TimeoutError" });
  });
}

beforeAll(async () => {
  await openSignups();
  setParameterReaderForTests(async (name) => (name.endsWith("/sender/github-webhook-secret") ? SECRET : "dummy-private-key"));
  setDestinationSecretReaderForTests({
    read: async (ref, expectedName) => {
      if (ref.name !== expectedName) throw new DestinationSecretError("secret_unavailable");
      if (readerMode !== "ok") throw new DestinationSecretError(readerMode);
      return VALID_WEBHOOK;
    },
  });
  global.fetch = jest.fn(async (url: unknown) => {
    sends.push(String(url));
    return Response.json({ id: MESSAGE_ID });
  }) as unknown as typeof fetch;
});

beforeEach(() => {
  sends.length = 0;
  readerMode = "ok";
});

/** The delivery as the Activity screen receives it. */
async function listed(w: World, deliveryId: string) {
  return (await listDeliveries(w.ctx, { limit: 10 })).items.find((i) => i.deliveryId === deliveryId);
}

describe("workspace delivery path", () => {
  it("sends once, stamps the delivery into the workspace's history, and tags children", async () => {
    const w = await world();
    const { status, deliveryId } = await deliver(pushBody(w));

    expect(status).toBe(200);
    expect(sends).toEqual([VALID_WEBHOOK.replace(/\?.*$/, "") + "?wait=true"]);

    const d = await delivery(deliveryId);
    expect(d).toMatchObject({
      status: "processed",
      workspace_id: w.ctx.workspaceId,
      GSI1PK: `WS#${w.ctx.workspaceId}#DELIVERY`,
      summary: {
        repo_full_name: "acme/r",
        event_type: "push",
        branch: "main",
        commit_count: 1,
        head_short_sha: "bbbbbbb",
        title: "feat: ship it",
      },
    });
    expect(d?.created_at).toBe(d?.received_at); // created_at taken from received_at

    const history = await listDeliveries(w.ctx, { limit: 10 });
    expect(history.items.map((i) => i.deliveryId)).toEqual([deliveryId]);
    expect(history.items[0]).toMatchObject({ status: "processed", summary: { repoFullName: "acme/r", commitCount: 1, title: "feat: ship it" } });

    const children = await getDeliveryChildren(w.ctx, deliveryId);
    expect(children?.notifications).toEqual([expect.objectContaining({ channel: "discord", destinationId: w.destinationId, status: "sent" })]);
    expect(children?.commits).toEqual([expect.objectContaining({ sha: "b".repeat(40), message: "feat: ship it" })]);
  });

  it("a redelivery of the same GitHub delivery sends nothing more", async () => {
    const w = await world();
    const body = pushBody(w);
    const first = await deliver(body);
    const second = await deliver(body, first.deliveryId);
    expect(second.status).toBe(200);
    expect(sends).toHaveLength(1);
  });

  it("still sends once when the claim is saved but its reply is lost", async () => {
    const w = await world();
    const handle = loseNextReply();

    const { status, deliveryId } = await deliver(pushBody(w));

    // The first two requests are the claim and the SDK's own retry of it.
    const bodies = handle.mock.calls.slice(0, 2).map(([request]) => String(request.body));
    expect(bodies[0]).toContain("claim_id");
    expect(bodies[1]).toBe(bodies[0]);
    expect(status).toBe(200);
    expect(sends).toHaveLength(1);
    expect(await delivery(deliveryId)).toMatchObject({ status: "processed", attempt_count: 1 });
  });

  it("another workspace never sees the delivery or its children", async () => {
    const a = await world();
    const b = await world();
    const { deliveryId } = await deliver(pushBody(a));

    expect((await listDeliveries(b.ctx, { limit: 50 })).items.map((i) => i.deliveryId)).not.toContain(deliveryId);
    expect(await getDeliveryChildren(b.ctx, deliveryId)).toBeNull();
  });

  it("ignores a suspended workspace: no send, no stamp, not in history", async () => {
    const w = await world();
    await ddb.send(
      new UpdateCommand({
        TableName: tableName(),
        Key: { PK: `WS#${w.ctx.workspaceId}`, SK: "META" },
        UpdateExpression: "SET #s = :s",
        ExpressionAttributeNames: { "#s": "status" },
        ExpressionAttributeValues: { ":s": "suspended" },
      }),
    );
    const { status, deliveryId } = await deliver(pushBody(w));

    expect(status).toBe(200);
    expect(sends).toHaveLength(0);
    const d = await delivery(deliveryId);
    expect(d).toMatchObject({ status: "ignored", error_message: "workspace_not_active" });
    expect(d).not.toHaveProperty("workspace_id");
    expect(d).not.toHaveProperty("GSI1PK");
  });

  it("ignores a repository record without a workspace as repo_not_tenant, even with a stored URL", async () => {
    const repoId = ghId();
    await ddb.send(
      new PutCommand({
        TableName: tableName(),
        Item: {
          PK: `REPO#${repoId}`,
          SK: "CONFIG",
          github_repo_id: repoId,
          is_active: true,
          watched_branch: "main",
          discord_webhook_url: "https://discord.com/api/webhooks/1/legacy-token",
        },
      }),
    );
    const { status, deliveryId } = await deliver(pushBody({ repoId, installationId: ghId() }));

    expect(status).toBe(200);
    expect(sends).toHaveLength(0);
    expect(await delivery(deliveryId)).toMatchObject({ status: "ignored", error_message: "repo_not_tenant" });
  });

  it("ignores a payload from a different installation than the repo was registered under", async () => {
    const w = await world();
    const { deliveryId } = await deliver(pushBody({ repoId: w.repoId, installationId: ghId() }));
    expect(sends).toHaveLength(0);
    expect(await delivery(deliveryId)).toMatchObject({ status: "ignored", error_message: "installation_mismatch" });
  });

  it("ignores an inactive repository and an unwatched branch", async () => {
    const w = await world();
    const { deliveryId } = await deliver(pushBody(w, { ref: "refs/heads/feature/x" }));
    expect(await delivery(deliveryId)).toMatchObject({ status: "ignored", error_message: "branch_not_watched" });

    await updateRepo(w.ctx, w.repoId, { isActive: false });
    const second = await deliver(pushBody(w));
    expect(await delivery(second.deliveryId)).toMatchObject({ status: "ignored", error_message: "repo_inactive" });
    expect(sends).toHaveLength(0);
  });

  it("a repo without a destination is processed and stamped with zero targets, and listed as not sent", async () => {
    const w = await world({ withDestination: false });
    const { deliveryId } = await deliver(pushBody(w));
    expect(sends).toHaveLength(0);
    expect(await delivery(deliveryId)).toMatchObject({ status: "processed", workspace_id: w.ctx.workspaceId });
    expect((await getDeliveryChildren(w.ctx, deliveryId))?.notifications).toEqual([]);
    expect(await listed(w, deliveryId)).toMatchObject({
      status: "failed",
      errorMessage: "Not sent: this repository has no Discord destination",
    });
  });

  it("a destination still pending its secret is never a target", async () => {
    const w = await world();
    await ddb.send(
      new UpdateCommand({
        TableName: tableName(),
        Key: { PK: `WS#${w.ctx.workspaceId}`, SK: `DEST#${w.destinationId}` },
        UpdateExpression: "SET #s = :p REMOVE secret_ref",
        ExpressionAttributeNames: { "#s": "status" },
        ExpressionAttributeValues: { ":p": "pending_secret" },
      }),
    );
    await deliver(pushBody(w));
    expect(sends).toHaveLength(0);
  });

  it("when the URL cannot be read, records the notification as failed, says so and sends nothing", async () => {
    const w = await world();
    readerMode = "secret_unavailable";
    const { deliveryId } = await deliver(pushBody(w));

    expect(sends).toHaveLength(0);
    const children = await getDeliveryChildren(w.ctx, deliveryId);
    expect(children?.notifications).toEqual([expect.objectContaining({ status: "failed", errorMessage: "secret_unavailable" })]);
    expect(await listed(w, deliveryId)).toMatchObject({
      status: "failed",
      errorMessage: "Not sent: the saved webhook URL could not be read",
    });
  });

  it("after a temporary Discord failure, a redelivery sends the message once and clears the error", async () => {
    const w = await world();
    const body = pushBody(w);
    // A wait longer than one run may take, so the sender gives up at once.
    (global.fetch as jest.Mock).mockResolvedValueOnce(new Response("busy", { status: 429, headers: { "retry-after": "60" } }));

    const { status, deliveryId } = await deliver(body);

    expect(status).toBe(500);
    expect(sends).toHaveLength(0);
    expect(await listed(w, deliveryId)).toMatchObject({ status: "failed", errorMessage: expect.stringContaining("temporary problem, status 429") });

    expect((await deliver(body, deliveryId)).status).toBe(200);
    expect((await deliver(body, deliveryId)).status).toBe(200);

    expect(sends).toHaveLength(1);
    const after = await listed(w, deliveryId);
    expect(after).toMatchObject({ status: "processed" });
    expect(after).not.toHaveProperty("errorMessage");
    const [notification] = (await getDeliveryChildren(w.ctx, deliveryId))!.notifications;
    expect(notification).toMatchObject({ status: "sent" });
    expect(notification).not.toHaveProperty("errorMessage");
  });

  it("a permanent Discord failure is final: the delivery is processed, never sent again and listed with its reason", async () => {
    const w = await world();
    const body = pushBody(w);
    (global.fetch as jest.Mock).mockResolvedValueOnce(new Response("Bad Request", { status: 400 }));

    const { status, deliveryId } = await deliver(body);

    expect(status).toBe(200);
    expect(await delivery(deliveryId)).toMatchObject({ status: "processed" });
    await deliver(body, deliveryId);
    expect(sends).toHaveLength(0);
    expect(await listed(w, deliveryId)).toMatchObject({
      status: "failed",
      errorMessage: "Not sent: Discord refused the message (status 400)",
    });
  });
});

describe("a webhook deleted in Discord", () => {
  const gone = () => Response.json({ message: "Unknown Webhook", code: 10015 }, { status: 404 });
  const activeDestinations = async (w: World) =>
    (await scanAll()).find((i) => i.PK === `WS#${w.ctx.workspaceId}` && i.SK === "META")?.active_destination_count;

  it("is called once: the destination is turned off with a reason and frees its slot", async () => {
    const w = await world();
    const fetchMock = global.fetch as jest.Mock;
    fetchMock.mockClear();
    fetchMock.mockResolvedValueOnce(gone());

    const deliveries = [];
    for (let i = 0; i < 3; i++) deliveries.push(await deliver(pushBody(w)));

    expect(deliveries.map((d) => d.status)).toEqual([200, 200, 200]);
    // The first is refused by Discord, the others never get that far. All three say so.
    for (const { deliveryId } of deliveries) {
      expect(await listed(w, deliveryId)).toMatchObject({
        status: "failed",
        errorMessage: "Not sent: the webhook no longer exists in Discord",
      });
    }

    expect(fetchMock.mock.calls.filter(([url]) => String(url).startsWith("https://discord.com/"))).toHaveLength(1);
    expect(await getDestination(w.ctx, w.destinationId)).toMatchObject({ status: "inactive", inactiveReason: "webhook_deleted" });
    expect(await activeDestinations(w)).toBe(0);
  });

  it("works again after reactivating and replacing the URL, and the reason is gone", async () => {
    const w = await world();
    (global.fetch as jest.Mock).mockResolvedValueOnce(gone());
    await deliver(pushBody(w));

    const reactivated = await updateDestination(w.ctx, w.destinationId, { isActive: true });
    expect(reactivated).toMatchObject({ status: "active" });
    expect(reactivated).not.toHaveProperty("inactiveReason");
    expect(await activeDestinations(w)).toBe(1);

    await deliver(pushBody(w));
    expect(sends).toHaveLength(1);
  });

  it("does not turn off a destination whose URL was replaced while the message was on its way", async () => {
    const w = await world();
    (global.fetch as jest.Mock).mockImplementationOnce(async () => {
      const writer = { put: async () => ({ version: 2 }) };
      await replaceDestinationWebhook(w.ctx, w.destinationId, VALID_WEBHOOK, writer);
      return gone();
    });

    await deliver(pushBody(w));

    expect(await getDestination(w.ctx, w.destinationId)).toMatchObject({ status: "active" });
    expect(await activeDestinations(w)).toBe(1);
  });
});

describe("event limit per workspace", () => {
  const minute = () => Math.floor(Date.now() / 60_000);
  /** Sets the workspace's counters for this minute and the next, in case the test crosses into it. */
  async function used(w: World, count: number) {
    for (const window of [minute(), minute() + 1]) {
      await ddb.send(new PutCommand({ TableName: tableName(), Item: { PK: `RATE#${w.ctx.workspaceId}`, SK: `events#${window}`, count, ttl: (window + 2) * 60 } }));
    }
  }

  it("sends the last event within the limit and fails the next one, which can be sent later", async () => {
    const [busy, other] = [await world(), await world()];
    await used(busy, WORKSPACE_EVENT_LIMIT - 1);

    expect((await deliver(pushBody(busy))).status).toBe(200);
    await used(busy, WORKSPACE_EVENT_LIMIT);
    const body = pushBody(busy);
    const { status, deliveryId } = await deliver(body);

    expect(status).toBe(500);
    expect(sends).toHaveLength(1);
    const [listed] = (await listDeliveries(busy.ctx, { limit: 10 })).items.filter((i) => i.deliveryId === deliveryId);
    expect(listed).toMatchObject({ status: "failed", errorMessage: "More than 60 events in one minute; this one is tried again later" });

    // Another workspace is not affected.
    expect((await deliver(pushBody(other))).status).toBe(200);
    expect(sends).toHaveLength(2);

    await used(busy, 0);
    expect((await deliver(body, deliveryId)).status).toBe(200);
    expect(sends).toHaveLength(3);
  });

  it("counts only events that would be sent", async () => {
    const w = await world();
    await deliver(pushBody(w, { ref: "refs/heads/feature/x" }));
    expect((await scanAll()).filter((i) => i.PK === `RATE#${w.ctx.workspaceId}`)).toEqual([]);

    await deliver(pushBody(w));
    const counters = (await scanAll()).filter((i) => i.PK === `RATE#${w.ctx.workspaceId}`);
    expect(counters).toEqual([expect.objectContaining({ count: 1, bucket: "events", ttl: expect.any(Number) })]);
  });
});

describe("installation events", () => {
  const installationEvent = (w: World, action: string) =>
    deliver(JSON.stringify({ action, installation: { id: Number(w.installationId) } }), undefined, "installation");

  it("removing the GitHub App ends the installation: later pushes are ignored", async () => {
    const w = await world();

    const { status, deliveryId } = await installationEvent(w, "deleted");

    expect(status).toBe(200);
    expect(await delivery(deliveryId)).toMatchObject({ status: "processed" });
    expect(await getInstallation(w.ctx, w.installationId)).toMatchObject({ status: "deleted" });
    const push = await deliver(pushBody(w));
    expect(await delivery(push.deliveryId)).toMatchObject({ status: "ignored", error_message: "installation_not_active" });
    expect(sends).toHaveLength(0);
  });

  it("reinstalling the GitHub App brings notifications back without adding the repository again", async () => {
    const w = await world();
    const githubUserId = (await getInstallation(w.ctx, w.installationId))!.claimedByGithubUserId;
    await installationEvent(w, "deleted");

    const reinstalled = { ...w, installationId: ghId() };
    await claimInstallation(w.ctx, verifiedInstallation({ installationId: reinstalled.installationId, githubUserId }));
    await saveVerifiedListing(
      w.ctx,
      verifiedListing({ installationId: reinstalled.installationId, githubUserId, repos: [{ repoId: w.repoId }] }),
    );

    await deliver(pushBody(reinstalled));
    expect(sends).toHaveLength(1);
    // Late events of the removed installation stay refused.
    const late = await deliver(pushBody(w));
    expect(await delivery(late.deliveryId)).toMatchObject({ status: "ignored", error_message: "installation_mismatch" });
    expect(sends).toHaveLength(1);
  });

  it.each(["created", "suspend", "unsuspend", "new_permissions_accepted"])("%s changes nothing", async (action) => {
    const w = await world();

    const { status, deliveryId } = await installationEvent(w, action);

    expect(status).toBe(200);
    expect(await delivery(deliveryId)).toMatchObject({ status: "ignored", error_message: "event_not_supported" });
    expect(await getInstallation(w.ctx, w.installationId)).toMatchObject({ status: "active" });
  });
});

describe("delivery children", () => {
  afterEach(() => setCommitReadLimitsForTests(undefined));

  const commit = (sha: string) => {
    const [template] = JSON.parse(pushBody({ repoId: "1", installationId: "1" })).commits;
    return { ...template, id: sha.repeat(40) };
  };
  const shas = async (ctx: WorkspaceContext, deliveryId: string) =>
    (await getDeliveryChildren(ctx, deliveryId))?.commits.map((c) => c.sha[0]);

  it("keeps a commit in every delivery that contained it", async () => {
    const w = await world();
    const first = await deliver(pushBody(w, { commits: [commit("a"), commit("b")] }));
    const second = await deliver(pushBody(w, { commits: [commit("b"), commit("c")] }));

    expect(await shas(w.ctx, first.deliveryId)).toEqual(["a", "b"]);
    expect(await shas(w.ctx, second.deliveryId)).toEqual(["b", "c"]);
  });

  it("reads one delivery's commits however many others the repository has", async () => {
    const w = await world();
    const { deliveryId } = await deliver(pushBody(w, { commits: [commit("b")] }));
    await deliver(pushBody(w, { commits: ["c", "d", "e", "f"].map(commit) }));
    setCommitReadLimitsForTests({ pageSize: 2, maxPages: 1 });

    expect(await shas(w.ctx, deliveryId)).toEqual(["b"]);
  });

  it("fails closed instead of returning a partial list when commits remain after the last allowed page", async () => {
    const w = await world();
    const { deliveryId } = await deliver(pushBody(w, { commits: ["a", "b", "c"].map(commit) }));
    setCommitReadLimitsForTests({ pageSize: 1, maxPages: 2 });

    await expect(getDeliveryChildren(w.ctx, deliveryId)).rejects.toBeInstanceOf(DeliveryChildrenIncompleteError);
  });

  it("never store an email address from the push", async () => {
    const w = await world();
    const { deliveryId } = await deliver(pushBody(w));
    expect(await shas(w.ctx, deliveryId)).toEqual(["b"]);
    expect(JSON.stringify(await scanAll())).not.toContain("p@example.com");
  });

  it("expire together with their delivery", async () => {
    const w = await world();
    const { deliveryId } = await deliver(pushBody(w));

    const expected = Math.floor(Date.now() / 1000) + HISTORY_RETENTION_DAYS * 24 * 60 * 60;
    const children = (await scanAll()).filter((i) => i.delivery_id === deliveryId);
    expect(children.map((i) => String(i.SK).split("#")[0]).sort()).toEqual(["COMMIT", "NOTIF"]);
    for (const item of [await delivery(deliveryId), ...children]) {
      expect(Math.abs(Number(item?.ttl) - expected)).toBeLessThan(60);
    }
  });
});

describe("delivery stamping", () => {
  it("a failed delivery is stamped and listed as failed with a masked error", async () => {
    const w = await world();
    const id = `stamp-fail-${Date.now()}`;
    await ddb.send(new PutCommand({ TableName: tableName(), Item: { PK: `DELIVERY#${id}`, SK: `DELIVERY#${id}`, status: "processing", event_type: "push", received_at: "2026-11-15T01:00:00.000Z", github_repo_id: w.repoId } }));

    await markDeliveryFailed(id, "post to https://discord.com/api/webhooks/1/tok-secret failed", {
      workspaceId: w.ctx.workspaceId,
      summary: { repo_full_name: "acme/r", event_type: "push" },
    });

    const listed = (await listDeliveries(w.ctx, { limit: 50 })).items.find((i) => i.deliveryId === id);
    expect(listed).toMatchObject({ status: "failed", receivedAt: "2026-11-15T01:00:00.000Z" });
    expect(listed?.errorMessage).not.toContain("tok-secret");
  });

  it("a delivery stamped for one workspace can never be re-stamped for another", async () => {
    const a = await world();
    const b = await world();
    const { deliveryId } = await deliver(pushBody(a));

    await expect(
      markDeliveryProcessed(deliveryId, { workspaceId: b.ctx.workspaceId, summary: { repo_full_name: "x", event_type: "push" } }),
    ).rejects.toMatchObject({ name: "ConditionalCheckFailedException" });
    expect(await delivery(deliveryId)).toMatchObject({ workspace_id: a.ctx.workspaceId });
  });

  it("lists newest first and pages with a workspace-bound cursor", async () => {
    const w = await world();
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      ids.push((await deliver(pushBody(w))).deliveryId);
      await new Promise((r) => setTimeout(r, 15)); // distinct received_at
    }
    const p1 = await listDeliveries(w.ctx, { limit: 2 });
    const p2 = await listDeliveries(w.ctx, { limit: 2, cursor: p1.nextCursor });
    expect([...p1.items, ...p2.items].map((i) => i.deliveryId)).toEqual([...ids].reverse());

    const other = await world();
    await expect(listDeliveries(other.ctx, { limit: 2, cursor: p1.nextCursor })).rejects.toMatchObject({ code: "invalid_request" });
  });
});
