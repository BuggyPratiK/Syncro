/**
 * The GitHub access-token request has a time limit, checked against the real
 * Octokit library: the limit relies on how Octokit builds its requests, which
 * the mock used by other tests cannot show. Octokit is ESM-only, so the code is
 * bundled as for Lambda and run in a separate Node process with a fake `fetch`.
 * No network access.
 */

import { execFileSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { buildSync } from "esbuild";

const SCRIPT = `
import { generateKeyPairSync } from "crypto";
import { setParameterReaderForTests } from "./src/config/secrets";
import { enrichCommits } from "./src/services/github.service";

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
setParameterReaderForTests(async () => privateKey);

const json = (body) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
let tokenRequests = 0;
let cancelled;
const firstTokenCancelled = new Promise((resolve) => (cancelled = resolve));

globalThis.fetch = (url, init) => {
  if (!String(url).includes("access_tokens")) {
    return Promise.resolve(json({ stats: { additions: 7, deletions: 1 }, files: [] }));
  }
  tokenRequests += 1;
  if (tokenRequests > 1) {
    const expires_at = new Date(Date.now() + 3600000).toISOString();
    return Promise.resolve(json({ token: "t", expires_at, permissions: {} }));
  }
  // The first token request hangs until it is cancelled.
  return new Promise((_, reject) => {
    init?.signal?.addEventListener("abort", () => {
      reject(init.signal.reason);
      cancelled(true);
    });
  });
};

const commit = { id: "a".repeat(40), added: [], removed: [], modified: [] };
const enrich = (remainingMs) =>
  enrichCommits(1, "acme", "app", [commit], { remainingMs: () => remainingMs });

const giveUp = new Promise((resolve) => setTimeout(() => resolve(false), 8000));
const started = Date.now();
const [first] = await enrich(7300);
const firstMs = Date.now() - started;
const wasCancelled = await Promise.race([firstTokenCancelled, giveUp]);
await new Promise((resolve) => setImmediate(resolve));
const [second] = wasCancelled ? await enrich(14000) : [{}];
process.stdout.write("RESULT" + JSON.stringify({
  firstMs, first: first.statsFromApi, wasCancelled, second: second.statsFromApi, tokenRequests,
}));
process.exit(0);
`;

it("cancels a stuck token request, so this delivery and later ones are not held up", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "syncro-octokit-"));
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

    const output = execFileSync(process.execPath, [outfile], {
      encoding: "utf8",
      env: { ...process.env }, // Jest's copy, with the settings from tests/setup.ts
      timeout: 20_000,
    });
    const result = JSON.parse(output.slice(output.indexOf("RESULT") + "RESULT".length));

    expect(result).toMatchObject({
      first: false,
      wasCancelled: true,
      second: true,
      tokenRequests: 2,
    });
    expect(result.firstMs).toBeLessThan(2000);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}, 30_000);
