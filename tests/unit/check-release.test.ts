/**
 * The check that runs after a deployment.
 */

import * as http from "http";
import type { AddressInfo } from "net";
import { releaseChecks, runCheck } from "../../scripts/check-release";

const OUTPUTS = {
  HealthUrl: "https://api.example/v1/health",
  WebhookUrl: "https://api.example/v1/webhooks/github",
  DynamoTableName: "syncro",
};

describe("releaseChecks", () => {
  it("checks the webhook API, including a signature that takes the secret to refuse", () => {
    const checks = releaseChecks(OUTPUTS);
    expect(checks.map((c) => [c.init?.method ?? "GET", c.url, c.expected])).toEqual([
      ["GET", OUTPUTS.HealthUrl, 200],
      ["POST", OUTPUTS.WebhookUrl, 401],
    ]);
    expect(checks[1].init?.headers).toMatchObject({ "x-hub-signature-256": expect.stringMatching(/^sha256=0{64}$/) });
  });

  it("also checks the dashboard API while it is deployed", () => {
    const checks = releaseChecks({ ...OUTPUTS, DashboardUrlA1B2C3D4: "https://dash.example" });
    expect(checks[2]).toMatchObject({ url: "https://dash.example/api/me", expected: 401 });
  });

  it("fails when the stack has no such outputs", () => {
    expect(() => releaseChecks({})).toThrow("HealthUrl and WebhookUrl are missing");
  });
});

describe("runCheck", () => {
  let server: http.Server;
  let url: string;
  let answers: number[];
  let seen: string[];

  beforeEach(async () => {
    seen = [];
    server = http.createServer((req, res) => {
      seen.push(`${req.method} ${String(req.headers["x-hub-signature-256"] ?? "")}`.trim());
      res.statusCode = answers.length > 1 ? answers.shift()! : answers[0];
      res.end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  });
  afterEach(() => new Promise((resolve) => server.close(resolve)));

  it("sends the request as described and accepts the expected status", async () => {
    answers = [401];
    const [, webhook] = releaseChecks({ ...OUTPUTS, WebhookUrl: url });
    expect(await runCheck(webhook, 1, 0)).toEqual({ ok: true, got: 401 });
    expect(seen).toEqual([`POST sha256=${"0".repeat(64)}`]);
  });

  it("waits for changed permissions to apply", async () => {
    answers = [500, 500, 401];
    expect(await runCheck({ name: "x", url, expected: 401 }, 3, 0)).toEqual({ ok: true, got: 401 });
  });

  it("gives up after the last attempt", async () => {
    answers = [500];
    expect(await runCheck({ name: "x", url, expected: 401 }, 2, 0)).toEqual({ ok: false, got: 500 });
    expect(seen).toHaveLength(2);
  });

  it("reports a failed connection without naming the address", async () => {
    const { ok, got } = await runCheck({ name: "x", url: "http://127.0.0.1:1/secret-host", expected: 200 }, 1, 0);
    expect(ok).toBe(false);
    expect(got).toBe("no connection");
  });
});
