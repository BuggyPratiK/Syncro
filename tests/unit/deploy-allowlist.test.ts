/**
 * The guard for the values, secrets and actions the workflows may use.
 */

import * as fs from "fs";
import * as path from "path";
import { checkPinnedActions, checkWorkflow, stepEnv } from "../../scripts/check-deploy-env-allowlist";

const workflows = path.resolve(__dirname, "../../.github/workflows");
// Git may check files out with Windows line endings; the patterns below expect "\n".
const real = fs.readFileSync(path.join(workflows, "deploy.yml"), "utf8").replace(/\r\n/g, "\n");

function workflow(envLines: string[], extraSteps = "", deployLines: string[] = []): string {
  return [
    "jobs:",
    "  verify:",
    "    steps:",
    "      - name: Checkout",
    "        uses: actions/checkout@v4",
    extraSteps,
    "      - name: CDK Synth",
    "        run: npm run cdk:synth",
    "        env:",
    ...envLines.map((l) => `          ${l}`),
    "      - name: CDK Deploy",
    "        run: npm run cdk:deploy",
    ...deployLines.map((l) => `        ${l}`),
    "      - name: After",
    "        run: echo done",
  ].join("\n");
}

const step = (run: string) => `      - name: Extra\n        run: ${run}`;
const VALID = ["GITHUB_APP_ID: ${{ vars.GH_APP_ID }}"];

describe("deploy env allowlist check", () => {
  it("accepts the repository's Deploy workflow", () => {
    expect(checkWorkflow(real)).toEqual([]);
    expect(Object.keys(stepEnv(real, "CDK Synth")!).sort()).toEqual([
      "AWS_REGION",
      "CORS_ORIGIN",
      "DASHBOARD_ENABLED",
      "GITHUB_APP_CLIENT_ID",
      "GITHUB_APP_ID",
      "GITHUB_APP_SLUG",
      "LOGTO_ALTERNATE_ISSUER",
      "LOGTO_ISSUER",
      "LOGTO_JWKS_URI",
      "LOGTO_SPA_CLIENT_ID",
      "LOG_LEVEL",
      "SECRETS_EPOCH",
    ]);
  });

  it("leaves the dashboard off unless the variable turns it on", () => {
    expect(stepEnv(real, "CDK Synth")!.DASHBOARD_ENABLED).toBe("${{ vars.DASHBOARD_ENABLED || 'false' }}");
  });

  it("reads only the named step's env block", () => {
    const wf = workflow([...VALID, "# a comment", ""]);
    expect(stepEnv(wf, "CDK Synth")).toEqual({ GITHUB_APP_ID: "${{ vars.GH_APP_ID }}" });
    expect(stepEnv(wf, "After")).toEqual({});
    expect(stepEnv(wf, "Missing")).toBeNull();
  });

  it.each([
    ["a non-allowlisted key", ["GITHUB_APP_PRIVATE_KEY: ${{ vars.X }}"], "Key not allowlisted"],
    ["the global Discord URL", ["DISCORD_WEBHOOK_URL: x"], "Key not allowlisted"],
    ["a legacy compatibility variable", ["LEGACY_COMPAT_ENABLED: ${{ vars.LEGACY_COMPAT_ENABLED }}"], "Key not allowlisted"],
    ["an allowlisted key sourced from a secret", ["GITHUB_APP_ID: ${{ secrets.GH_APP_ID }}"], "must not be sourced from a GitHub Actions secret"],
    ["the account ID in the public artifact", ["CORS_ORIGIN: ${{ secrets.AWS_ACCOUNT_ID }}"], "must not be sourced from a GitHub Actions secret"],
    ["a PEM literal", ["SECRETS_EPOCH: -----BEGIN RSA PRIVATE KEY-----"], "looks like a secret"],
    ["a GitHub token literal", ["SECRETS_EPOCH: ghs_abcdefghijklmnopqrstuvwxyz0123"], "looks like a secret"],
    ["a current GitHub installation token literal", ["SECRETS_EPOCH: ghs_123456_eyJhbGciOiJSUzI1NiJ9.payload.sig"], "looks like a secret"],
    ["a Discord webhook URL literal", ["CORS_ORIGIN: https://discord.com/api/webhooks/123/token"], "looks like a secret"],
  ])("rejects %s", (_label, envLines, message) => {
    expect(checkWorkflow(workflow(envLines)).join("\n")).toContain(message);
  });

  it.each([
    ["an application secret", step("echo ${{ secrets.GH_APP_PRIVATE_KEY }}")],
    ["a permanent AWS key", "      - uses: x\n        with:\n          aws-access-key-id: ${{ secrets.AWS_ACCESS_KEY_ID }}"],
    ["a secret next to the allowed one", step("echo ${{ secrets.AWS_ACCOUNT_ID }} ${{ secrets.OTHER }}")],
    ["a name that only starts like the allowed one", step("echo ${{ secrets.AWS_ACCOUNT_ID_2 }}")],
    ["index access", step("echo ${{ secrets['GH_WEBHOOK_SECRET'] }}")],
    ["all secrets at once", step("echo ${{ toJSON(secrets) }}")],
    ["secrets handed to another workflow", "    secrets: inherit"],
  ])("rejects %s anywhere in the workflow", (_label, lines) => {
    expect(checkWorkflow(workflow(VALID, lines)).join("\n")).toContain("Only the secret AWS_ACCOUNT_ID may be used");
  });

  it("allows the account ID outside the synth step", () => {
    expect(checkWorkflow(workflow(VALID, step("echo ${{ secrets.AWS_ACCOUNT_ID }}")))).toEqual([]);
  });

  it("rejects settings on the deploy step, which would not match the synthesized stack", () => {
    expect(checkWorkflow(workflow(VALID, "", ["env:", "  LOG_LEVEL: debug"]))).toEqual(["The CDK Deploy step must not set LOG_LEVEL"]);
  });

  it("fails when a step or its env block is missing, or a line cannot be parsed", () => {
    expect(checkWorkflow("jobs:\n  deploy:\n    steps: []\n")).toEqual(['Could not find the "CDK Synth" step and its env block']);
    expect(checkWorkflow(workflow([]).replace("        env:\n", ""))[0]).toContain("Could not find");
    expect(checkWorkflow(workflow(VALID).replace("name: CDK Deploy", "name: Other"))[0]).toContain('"CDK Deploy"');
    expect(checkWorkflow(workflow(["not a key value line"]))[0]).toContain("Unparseable env line");
    expect(checkWorkflow(workflow([]).replace("        env:", "        env: { LOG_LEVEL: x }"))[0]).toContain("Unparseable env");
  });
});

describe("pinned actions", () => {
  it.each(fs.readdirSync(workflows))("%s pins every action to a commit", (file) => {
    const text = fs.readFileSync(path.join(workflows, file), "utf8");
    expect(text).toMatch(/uses: /);
    expect(checkPinnedActions(text)).toEqual([]);
  });

  it("reports tags, branches and short commit IDs", () => {
    const sha = "3d3c42e5aac5ba805825da76410c181273ba90b1";
    const uses = ["a/b@v4", "a/c@main", "a/d@3d3c42e", `a/e@${sha} # v7.0.1`, "./local", `"a/f@${sha}"`];
    const text = [...uses.map((u) => `        uses: ${u}`), "      - uses: a/g@v1"].join("\n");
    expect(checkPinnedActions(text).map((p) => p.split(": ")[1])).toEqual(["a/b@v4", "a/c@main", "a/d@3d3c42e", "a/g@v1"]);
  });
});

describe("Deploy workflow", () => {
  const [verify, deploy] = real.split(/^  deploy:$/m);

  it("runs package code only in the job that cannot sign in to AWS", () => {
    expect(verify).toMatch(/^permissions:\n  contents: read$/m);
    expect(verify).not.toMatch(/id-token|environment:|secrets\./);
    expect(deploy).toMatch(/^    needs: verify$/m);
    expect(deploy).toMatch(/^    environment: production$/m);
    expect(deploy).toMatch(/^      id-token: write$/m);
    expect(deploy).toMatch(/run: npm ci --ignore-scripts$/m);
    expect(deploy).not.toMatch(/npm test|npm run (build|cdk:synth)|npx /);
  });

  it("signs in only after the allowlist, stale-commit and cutover checks, and checks the release last", () => {
    const order = [
      "Deploy env allowlist check",
      "CDK Synth",
      "Stale-commit guard (before credentials)",
      "Tenant cutover readiness gate",
      "Configure AWS credentials",
      "Stale-commit guard (immediately before deploy)",
      "CDK Deploy",
      "Release check",
    ].map((n) => real.indexOf(`- name: ${n}`));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(real).toMatch(/TENANT_CUTOVER_READY: \$\{\{ vars\.TENANT_CUTOVER_READY \}\}/);
    expect(real).toMatch(/!= "confirmed"/);
  });
});
