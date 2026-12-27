/**
 * Checks from the outside that a finished deployment works.
 *
 *   node scripts/check-release.ts <outputs.json>
 *
 * The argument is the file written by `cdk deploy --outputs-file`. Fails
 * (exit 1) unless every request gets the expected answer.
 *
 * It runs in the job that can sign in to AWS, so it uses nothing but Node.js.
 * API addresses are never printed, because the log is public.
 */

import * as fs from "fs";

export interface Check {
  /** Shown in the log. */
  name: string;
  url: string;
  init?: RequestInit;
  expected: number;
}

/** The requests to make, given the outputs of the deployed stack. */
export function releaseChecks(outputs: Record<string, string>): Check[] {
  const { HealthUrl, WebhookUrl } = outputs;
  if (!HealthUrl || !WebhookUrl) throw new Error("The stack outputs HealthUrl and WebhookUrl are missing");

  const checks: Check[] = [
    { name: "Webhook API is up", url: HealthUrl, expected: 200 },
    {
      // Refusing a signature takes the webhook secret, so this also shows that the
      // function can still read its secrets. If it cannot, it answers 500.
      name: "Webhook with a wrong signature is refused",
      url: WebhookUrl,
      init: {
        method: "POST",
        headers: { "content-type": "application/json", "x-hub-signature-256": `sha256=${"0".repeat(64)}` },
        body: "{}",
      },
      expected: 401,
    },
  ];

  // Present only while the dashboard is deployed; CDK adds a suffix to the name.
  const dashboard = Object.entries(outputs).find(([key]) => key.startsWith("DashboardUrl"));
  if (dashboard) {
    checks.push({ name: "Dashboard API asks for a sign-in", url: `${dashboard[1]}/api/me`, expected: 401 });
  }
  return checks;
}

/** Status of one request, or why there was none. The reason never contains the address. */
async function statusOf(check: Check): Promise<number | string> {
  try {
    return (await fetch(check.url, { ...check.init, signal: AbortSignal.timeout(20_000) })).status;
  } catch (error) {
    return error instanceof Error && error.name === "TimeoutError" ? "no answer in time" : "no connection";
  }
}

/** Repeats a failed check, because changed permissions take a few seconds to apply everywhere. */
export async function runCheck(check: Check, attempts = 6, waitMs = 5_000): Promise<{ ok: boolean; got: number | string }> {
  for (let attempt = 1; ; attempt++) {
    const got = await statusOf(check);
    if (got === check.expected) return { ok: true, got };
    if (attempt >= attempts) return { ok: false, got };
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
}

async function main(): Promise<void> {
  const file = process.argv[2];
  if (!file) throw new Error("Usage: node scripts/check-release.ts <outputs.json>");
  const { SyncroStack } = JSON.parse(fs.readFileSync(file, "utf8")) as { SyncroStack?: Record<string, string> };

  for (const check of releaseChecks(SyncroStack ?? {})) {
    const { ok, got } = await runCheck(check);
    if (ok) {
      console.log(`release check: OK - ${check.name}`);
    } else {
      console.error(`release check: FAILED - ${check.name}: expected ${check.expected}, got ${got}`);
      process.exitCode = 1;
    }
  }
}

// Not `require.main`: Node.js runs this file as an ES module, the tests load it as CommonJS.
if (process.argv[1]?.endsWith("check-release.ts")) {
  main().catch((error: unknown) => {
    console.error(`release check: ${error instanceof Error ? error.message : "failed"}`);
    process.exitCode = 1;
  });
}
