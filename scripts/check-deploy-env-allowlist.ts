/**
 * CI guard for the workflows.
 *
 *   npx ts-node scripts/check-deploy-env-allowlist.ts [path/to/deploy.yml]
 *
 * The Deploy workflow may pass only allowlisted, non-secret values into the
 * stack. Fails (exit 1) when:
 * - the "CDK Synth" step or its `env:` block cannot be found;
 * - that env contains a key that is not on the allowlist, or a value that looks
 *   like a secret (PEM key, GitHub token, Discord webhook URL);
 * - the "CDK Deploy" step is missing or has settings of its own, which would
 *   suggest that the stack is not the one the verify job built;
 * - the workflow uses any GitHub Actions secret other than the AWS account ID.
 *
 * Every workflow must also pin the actions it uses to a commit, because a tag
 * can be moved to different code after it was reviewed.
 *
 * Application secrets live in SSM Parameter Store and never pass through the
 * workflow. Deliberately dependency-free (a small line-based reader for this
 * one workflow shape) and strict: anything it cannot parse is a failure.
 */

import * as fs from "fs";
import * as path from "path";

/** Keys the CDK synth step may set. All values are non-secret. */
export const DEPLOY_ENV_ALLOWLIST: readonly string[] = [
  "AWS_REGION",
  "LOG_LEVEL",
  "GITHUB_APP_ID",
  "GITHUB_APP_CLIENT_ID",
  "GITHUB_APP_SLUG",
  "LOGTO_ISSUER",
  "LOGTO_ALTERNATE_ISSUER",
  "LOGTO_JWKS_URI",
  "LOGTO_SPA_CLIENT_ID",
  "CORS_ORIGIN",
  "DASHBOARD_ENABLED",
  "SECRETS_EPOCH",
];

/** Not sensitive, but stored as a secret so that GitHub hides it in the public log. */
const ALLOWED_SECRET = "AWS_ACCOUNT_ID";

export const SECRET_VALUE_PATTERNS: readonly RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bgh[pousr]_[A-Za-z0-9._-]{20,}/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/,
  /discord(?:app)?\.com\/api\/webhooks\/\d+\/[^\s"']+/i,
];

const indentOf = (line: string) => line.length - line.trimStart().length;

/** The `env:` map of the named step: empty if it has none, null if there is no such step. */
export function stepEnv(workflow: string, stepName: string): Record<string, string> | null {
  const lines = workflow.split(/\r?\n/);
  const start = lines.findIndex((l) => l.match(/^\s*-\s+name:\s*(.*?)\s*$/)?.[1].replace(/^(["'])(.*)\1$/, "$2") === stepName);
  if (start === -1) return null;
  const stepIndent = indentOf(lines[start]);

  let envIndent = -1;
  const env: Record<string, string> = {};
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "" || line.trim().startsWith("#")) continue;
    const indent = indentOf(line);
    if (indent <= stepIndent) break; // next step or end of the steps list
    if (envIndent === -1) {
      if (/^\s*env:/.test(line)) {
        if (!/^\s*env:\s*$/.test(line)) throw new Error(`Unparseable env in the ${stepName} step: ${line.trim()}`);
        envIndent = indent;
      }
      continue;
    }
    if (indent <= envIndent) break; // left the env block
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/);
    if (!m) throw new Error(`Unparseable env line in the ${stepName} step: ${line.trim()}`);
    env[m[1]] = m[2].trim();
  }
  return env;
}

/** Problems with the values the Deploy workflow passes on. */
export function checkWorkflow(workflow: string): string[] {
  const problems: string[] = [];
  let synth: Record<string, string> | null;
  let deploy: Record<string, string> | null;
  try {
    synth = stepEnv(workflow, "CDK Synth");
    deploy = stepEnv(workflow, "CDK Deploy");
  } catch (error) {
    return [(error as Error).message];
  }
  if (!synth || Object.keys(synth).length === 0) return ['Could not find the "CDK Synth" step and its env block'];
  if (!deploy) return ['Could not find the "CDK Deploy" step'];

  for (const [key, value] of Object.entries(synth)) {
    if (!DEPLOY_ENV_ALLOWLIST.includes(key)) problems.push(`Key not allowlisted for the CDK synth step: ${key}`);
    if (SECRET_VALUE_PATTERNS.some((p) => p.test(value))) problems.push(`Value of ${key} looks like a secret`);
    if (/\bsecrets\b/.test(value)) problems.push(`${key} must not be sourced from a GitHub Actions secret`);
  }
  for (const key of Object.keys(deploy)) problems.push(`The CDK Deploy step must not set ${key}`);

  // Covers secrets.NAME, secrets['NAME'], toJSON(secrets) and `secrets: inherit`.
  for (const line of workflow.split(/\r?\n/)) {
    if (line.trim().startsWith("#")) continue;
    const expressions = [...line.matchAll(/\$\{\{(.*?)\}\}/g)].map((m) => m[1]).join(" ");
    const rest = expressions.replace(new RegExp(`\\bsecrets\\.${ALLOWED_SECRET}\\b`, "g"), "");
    if (/\bsecrets\b/.test(rest) || /^\s*secrets\s*:/.test(line)) {
      problems.push(`Only the secret ${ALLOWED_SECRET} may be used (application secrets live in SSM): ${line.trim()}`);
    }
  }
  return problems;
}

/** Actions that are not pinned to a full commit ID. */
export function checkPinnedActions(workflow: string): string[] {
  return workflow
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*(?:-\s+)?["']?uses["']?\s*:\s*["']?([^\s"'#]+)/)?.[1])
    .filter((action) => action !== undefined && !action.startsWith("./") && !/@[0-9a-f]{40}$/.test(action))
    .map((action) => `Action is not pinned to a commit ID: ${action}`);
}

function main(): void {
  const dir = path.resolve(__dirname, "../.github/workflows");
  const problems = checkWorkflow(fs.readFileSync(process.argv[2] ?? path.join(dir, "deploy.yml"), "utf8"));
  for (const file of fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))) {
    problems.push(...checkPinnedActions(fs.readFileSync(path.join(dir, file), "utf8")).map((p) => `${file}: ${p}`));
  }
  if (problems.length > 0) {
    problems.forEach((p) => console.error(`deploy env allowlist: ${p}`));
    process.exitCode = 1;
    return;
  }
  console.log("deploy env allowlist: OK");
}

if (require.main === module) main();
