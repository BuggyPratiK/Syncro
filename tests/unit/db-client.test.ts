/**
 * DynamoDB client time limits, against a local HTTP server that stalls.
 * No AWS or network access.
 */

import * as http from "http";
import type { AddressInfo } from "net";
import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { AWS_REQUEST_TIMEOUTS } from "../../src/config/aws-timeouts";
import { resetEnvCacheForTests } from "../../src/config/env";
import { ddb, destroyClient } from "../../src/db/client";

const originalEnv = { ...process.env };
let server: http.Server | undefined;

/** Starts a server that never answers the first `stalled` requests, then answers normally. */
async function startServer(stalled: number): Promise<() => number> {
  let requests = 0;
  server = http.createServer((req, res) => {
    requests += 1;
    if (requests <= stalled) return;
    req.resume();
    res.writeHead(200, { "content-type": "application/x-amz-json-1.0" });
    res.end(JSON.stringify({ Item: { PK: { S: "found" } } }));
  });
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  process.env.DYNAMODB_ENDPOINT = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.AWS_ACCESS_KEY_ID = "local";
  process.env.AWS_SECRET_ACCESS_KEY = "local";
  resetEnvCacheForTests();
  return () => requests;
}

const read = () => ddb.send(new GetCommand({ TableName: "t", Key: { PK: "a", SK: "b" } }));

describe("DynamoDB client time limits", () => {
  afterEach(async () => {
    destroyClient();
    server?.closeAllConnections();
    await new Promise((resolve) => (server ? server.close(resolve) : resolve(undefined)));
    server = undefined;
    process.env = { ...originalEnv };
    resetEnvCacheForTests();
  });

  it("gives up on a stalled request and succeeds on the retry", async () => {
    const requests = await startServer(1);

    const out = await read();

    expect(out.Item).toEqual({ PK: "found" });
    expect(requests()).toBe(2);
  }, 10_000);

  it("fails with a timeout, well within the 15-second webhook run, when every attempt stalls", async () => {
    const requests = await startServer(Infinity);
    const started = Date.now();

    await expect(read()).rejects.toMatchObject({ name: "TimeoutError" });

    expect(requests()).toBe(3);
    expect(Date.now() - started).toBeLessThan(10_000);
  }, 15_000);

  it("turns a passed limit into an error instead of a warning", () => {
    expect(AWS_REQUEST_TIMEOUTS.throwOnRequestTimeout).toBe(true);
  });
});
