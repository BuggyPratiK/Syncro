/**
 * The scheduled Lambdas against the real Octokit library: requests are signed as
 * the GitHub App or an installation, and the raw delivery list is readable. The mock used by other tests
 * cannot show either. Octokit is ESM-only, so the code is bundled as for Lambda
 * and run in a separate Node process with a fake `fetch`. No network access.
 */

import { execFileSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { buildSync } from "esbuild";

const SETUP = `
import { generateKeyPairSync } from "crypto";
import { setParameterReaderForTests } from "./src/config/secrets";

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const secrets = [];
setParameterReaderForTests(async (name) => (secrets.push(name), privateKey));

const calls = [];
const headers = { "content-type": "application/json" };
/** Records the request and who it was signed as: the App ID of a JWT, or the token itself. */
const record = (url, init) => {
  const token = String(init.headers.authorization).replace(/^(bearer|token) /i, "");
  const jwt = token.split(".");
  const signedAs = jwt.length === 3 ? String(JSON.parse(Buffer.from(jwt[1], "base64url")).iss) : token;
  calls.push({ method: init.method, url: String(url), signedAs, timeLimit: init.signal instanceof AbortSignal });
};
const finish = () => {
  process.stdout.write("RESULT" + JSON.stringify({ calls, secrets }));
  process.exit(0);
};
`;

const REDELIVER = `
import { handler } from "./src/recovery/handler";

globalThis.fetch = async (url, init) => {
  record(url, init);
  if (init.method === "POST") return new Response("{}", { status: 202, headers });
  const delivered_at = new Date(Date.now() - 600000).toISOString();
  const body = '[{"id":9007199254740993123,"guid":"g","delivered_at":"' + delivered_at +
    '","redelivery":false,"status_code":500}]';
  return new Response(body, { headers });
};

await handler({}, { getRemainingTimeInMillis: () => 180000 });
finish();
`;

const CHECK_ADMINS = `
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { getDdbDocClient } from "./src/db/client";
import { handler } from "./src/recovery/check-admins.handler";

getDdbDocClient().send = async (command) => {
  if (command instanceof UpdateCommand) {
    calls.push({ update: command.input.Key.PK, status: command.input.ExpressionAttributeValues[":status"] });
  }
  return command instanceof GetCommand
    ? { Item: { installation_id: "7", workspace_id: "ws_11111111-1111-4111-8111-111111111111",
        claimed_by_github_user_id: "9", status: "active", verified_at: "2026-12-01T00:00:00Z" } }
    : {};
};
globalThis.fetch = async (url, init) => {
  record(url, init);
  const path = new URL(url).pathname;
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (path === "/app/installations") {
    return json([{ id: 7, target_type: "Organization", suspended_at: null, account: { id: 42, login: "acme" } }]);
  }
  if (path.endsWith("/access_tokens")) {
    return json({ token: "installation-token", expires_at: new Date(Date.now() + 3600000).toISOString(), permissions: {} }, 201);
  }
  if (path === "/user/9") return json({ id: 9, login: "jo" });
  return json({ message: "Not Found" }, 404);
};

await handler({}, { getRemainingTimeInMillis: () => 600000 });
finish();
`;

/** Runs a script in its own Node process and returns what it recorded. */
function run(script: string): { calls: unknown[]; secrets: string[] } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "syncro-recovery-"));
  try {
    const outfile = path.join(dir, "run.mjs");
    buildSync({
      stdin: { contents: SETUP + script, resolveDir: path.resolve(__dirname, "../.."), loader: "js" },
      bundle: true,
      platform: "node",
      format: "esm",
      target: "node24",
      outfile,
      logLevel: "error",
      banner: {
        js: 'import { createRequire } from "module"; const require = createRequire(import.meta.url);',
      },
    });

    // Without the webhook secret's name: these Lambdas are not given it.
    const { GITHUB_WEBHOOK_SECRET_PARAM: _unused, ...env } = process.env;
    const output = execFileSync(process.execPath, [outfile], { encoding: "utf8", env, timeout: 20_000 });
    return JSON.parse(output.slice(output.indexOf("RESULT") + "RESULT".length));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const API = "https://api.github.com";
const KEY_ONLY = ["/syncro/prod/sender/github-app-private-key"];

it("asks for a failed delivery, signed as the GitHub App", () => {
  const list = `${API}/app/hook/deliveries`;
  expect(run(REDELIVER)).toEqual({
    calls: [
      { method: "GET", url: `${list}?per_page=100`, signedAs: "123456", timeLimit: true },
      { method: "POST", url: `${list}/9007199254740993123/attempts`, signedAs: "123456", timeLimit: true },
    ],
    secrets: KEY_ONLY,
  });
}, 30_000);

it("checks an administrator with the installation's own access and pauses the installation", () => {
  const get = (path: string, signedAs: string) => ({ method: "GET", url: `${API}${path}`, signedAs, timeLimit: true });
  expect(run(CHECK_ADMINS)).toEqual({
    calls: [
      get("/app/installations?per_page=100&page=1", "123456"),
      { method: "POST", url: `${API}/app/installations/7/access_tokens`, signedAs: "123456", timeLimit: true },
      get("/user/9", "installation-token"),
      get("/orgs/acme/memberships/jo", "installation-token"),
      { update: "INSTALLATION#7", status: "paused" },
    ],
    secrets: KEY_ONLY,
  });
}, 30_000);
