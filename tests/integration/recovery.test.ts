/**
 * The recovery Lambda against the real Octokit library: requests are signed as
 * the GitHub App, and the raw list is readable. The mock used by other tests
 * cannot show either. Octokit is ESM-only, so the code is bundled as for Lambda
 * and run in a separate Node process with a fake `fetch`. No network access.
 */

import { execFileSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { buildSync } from "esbuild";

const SCRIPT = `
import { generateKeyPairSync } from "crypto";
import { setParameterReaderForTests } from "./src/config/secrets";
import { handler } from "./src/recovery/handler";

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const secrets = [];
setParameterReaderForTests(async (name) => (secrets.push(name), privateKey));

const calls = [];
globalThis.fetch = async (url, init) => {
  const jwt = String(init.headers.authorization).replace(/^bearer /i, "").split(".");
  const issuer = jwt.length === 3 ? JSON.parse(Buffer.from(jwt[1], "base64url")).iss : null;
  calls.push({ method: init.method, url: String(url), issuer: String(issuer) });
  const headers = { "content-type": "application/json" };
  if (init.method === "POST") return new Response("{}", { status: 202, headers });
  const delivered_at = new Date(Date.now() - 600000).toISOString();
  const body = '[{"id":9007199254740993123,"guid":"g","delivered_at":"' + delivered_at +
    '","redelivery":false,"status_code":500}]';
  return new Response(body, { headers });
};

await handler({}, { getRemainingTimeInMillis: () => 180000 });
process.stdout.write("RESULT" + JSON.stringify({ calls, secrets }));
process.exit(0);
`;

it("signs its requests as the GitHub App and asks for the failed delivery", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "syncro-recovery-"));
  try {
    const outfile = path.join(dir, "run.mjs");
    buildSync({
      stdin: { contents: SCRIPT, resolveDir: path.resolve(__dirname, "../.."), loader: "js" },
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

    // Without the webhook secret's name: the recovery Lambda is not given it.
    const { GITHUB_WEBHOOK_SECRET_PARAM: _unused, ...env } = process.env;
    const output = execFileSync(process.execPath, [outfile], { encoding: "utf8", env, timeout: 20_000 });
    const result = JSON.parse(output.slice(output.indexOf("RESULT") + "RESULT".length));

    const api = "https://api.github.com/app/hook/deliveries";
    expect(result).toEqual({
      calls: [
        { method: "GET", url: `${api}?per_page=100`, issuer: "123456" },
        { method: "POST", url: `${api}/9007199254740993123/attempts`, issuer: "123456" },
      ],
      secrets: ["/syncro/prod/sender/github-app-private-key"],
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}, 30_000);
