/**
 * The one-off clean-up of old commit and notification records, against DynamoDB Local.
 */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { BatchWriteCommand } from "@aws-sdk/lib-dynamodb";
import { parseArgs, run, type OperatorClients } from "../../scripts/operator";
import { tenantKeys } from "../../src/db/table";
import { VALID_WEBHOOK } from "./fixtures";
import { scanAll, tableName, testDocClient, useTestTable } from "./harness";

useTestTable();

const DAY = 24 * 60 * 60;

describe("operator expire-history", () => {
  const doc = testDocClient();
  const dynamo = new DynamoDBClient({
    endpoint: process.env.DYNAMODB_ENDPOINT,
    region: "ap-southeast-2",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  });
  const ssm = { send: () => Promise.reject(new Error("Not needed")) } as unknown as OperatorClients["ssm"];
  afterAll(() => {
    doc.destroy();
    dynamo.destroy();
  });

  async function put(items: Array<Record<string, unknown>>) {
    for (let i = 0; i < items.length; i += 25) {
      const requests = items.slice(i, i + 25).map((Item) => ({ PutRequest: { Item } }));
      await doc.send(new BatchWriteCommand({ RequestItems: { [tableName()]: requests } }));
    }
  }

  async function expire(...options: string[]) {
    const lines: string[] = [];
    const args = parseArgs(["expire-history", "--table", tableName(), ...options], {});
    const written = await run({ dynamo, ssm }, args, { print: (line) => lines.push(line), ask: async () => tableName() });
    return { written, text: lines.join("\n") };
  }

  it("gives old records an expiry, removes emails, and touches nothing else", async () => {
    // Large enough that reading the table takes more than one page.
    const oldCommits = Array.from({ length: 160 }, (_, i) => ({
      PK: "REPO#1",
      SK: `COMMIT#${i.toString(16).padStart(40, "0")}`,
      message: "m".repeat(10_000),
      author_name: "Someone",
      author_email: "someone@example.com",
      committed_at: "1999-01-01T00:00:00Z",
    }));
    const oldNotification = { PK: "REPO#1", SK: "NOTIF#d1#discord", status: "sent", created_at: "2026-01-01T00:00:00Z" };
    const expiring = { PK: "REPO#2", SK: "COMMIT#d2#a", message: "m", ttl: 4_000_000_000 };
    const others = [
      expiring,
      { ...tenantKeys.repo("3"), discord_webhook_url: VALID_WEBHOOK },
      { PK: "SYSTEM#COUNTERS", SK: "SSM_DEST_PARAMS", count: 3 },
    ];
    await put([...oldCommits, oldNotification, { ...expiring, SK: "COMMIT#d2#b", author_email: "someone@example.com" }, ...others]);

    const before = await scanAll();
    const shown = await expire();
    expect(shown.written).toBe(false);
    expect(shown.text).toContain("161 commit and 1 notification records");
    expect(shown.text).not.toMatch(/example\.com|webhooks/);
    expect(await scanAll()).toEqual(before);

    const now = Math.floor(Date.now() / 1000);
    expect((await expire("--apply")).written).toBe(true);

    const after = new Map((await scanAll()).map((item) => [`${String(item.PK)}/${String(item.SK)}`, item]));
    expect(after.size).toBe(before.length);
    for (const { author_email: _removed, ...rest } of oldCommits) {
      const { ttl, ...saved } = after.get(`${rest.PK}/${rest.SK}`)!;
      expect(saved).toEqual(rest);
      expect(Number(ttl) - now).toBeGreaterThanOrEqual(30 * DAY);
      expect(Number(ttl) - now).toBeLessThan(30 * DAY + 120);
    }
    expect(after.get("REPO#1/NOTIF#d1#discord")).toEqual({ ...oldNotification, ttl: expect.any(Number) });
    // A record that already had an expiry keeps it.
    expect(after.get("REPO#2/COMMIT#d2#b")).toEqual({ ...expiring, SK: "COMMIT#d2#b" });
    for (const item of others) expect(after.get(`${item.PK}/${item.SK}`)).toEqual(item);

    expect(await expire("--apply")).toMatchObject({ written: false, text: expect.stringContaining("nothing to do") });
  });
});
