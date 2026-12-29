/**
 * Permission assertions for the dashboard and sender roles on the synthesized
 * template. Bundling is disabled, so no Lambda code is built and nothing
 * touches AWS.
 *
 * Model under test (stored Discord webhook URLs in SSM):
 *   dashboard: put destination parameters; never read them; read only its own OAuth secret
 *   sender:    read destination parameters and its two secrets; never write
 *   neither:   a KMS Allow or a customer-managed key; the dashboard has one KMS
 *              Deny that blocks decrypting destination parameters
 */

import * as fs from "fs";
import * as path from "path";
import * as cdk from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { SyncroStack, type SyncroStackProps } from "../../infra/lib/syncro-stack";
import {
  DASHBOARD_DESTINATION_PARAM_PATTERN,
  DASHBOARD_DYNAMODB_ACTIONS,
  DASHBOARD_PARAMS,
  DASHBOARD_ROUTES,
} from "../../infra/lib/dashboard";
import { ROUTES } from "../../src/contracts/routes";
import { dashboardParamNames, deriveDestinationParamName } from "../../src/secrets/param-names";
import { dashboardEnvSchema, parseDashboardEnv } from "../../src/config/env";
import { SECRET_VALUE_PATTERNS, stepEnv } from "../../scripts/check-deploy-env-allowlist";
import { releaseChecks } from "../../scripts/check-release";

const ENV = { account: "123456789012", region: "ap-southeast-2" };

const DASHBOARD_CONFIG: NonNullable<SyncroStackProps["dashboard"]> = {
  githubAppClientId: "Iv23liTestClient01",
  githubAppSlug: "syncro-test",
  logtoIssuer: "https://tenant.logto.app/oidc",
  logtoJwksUri: "https://tenant.logto.app/oidc/jwks",
  logtoSpaClientId: "spaclientid01",
  corsOrigin: "https://syncro.vercel.app",
};

function synth(props: Partial<SyncroStackProps> = {}) {
  const app = new cdk.App({ context: { "aws:cdk:bundling-stacks": [] } });
  const stack = new SyncroStack(app, "TestStack", { env: ENV, githubAppId: "123456", ...props });
  return Template.fromStack(stack);
}

type Statement = { Sid?: string; Action: string | string[]; Resource?: unknown; Effect: string; Condition?: unknown };
type PolicyResource = { Properties: { PolicyDocument: { Statement: Statement[] }; Roles: Array<{ Ref: string }> } };

const actionsOf = (s: Statement) => (Array.isArray(s.Action) ? s.Action : [s.Action]);
const resourcesOf = (s: Statement) => (Array.isArray(s.Resource) ? s.Resource : [s.Resource]);

/** Logical ID of the role whose ID contains `fragment`. */
function roleId(template: Template, fragment: string): string {
  const ids = Object.keys(template.findResources("AWS::IAM::Role")).filter((id) => id.includes(fragment));
  expect(ids).toHaveLength(1);
  return ids[0];
}

/** Every inline-policy statement attached to the role. */
function statementsOf(template: Template, role: string): Statement[] {
  return (Object.values(template.findResources("AWS::IAM::Policy")) as PolicyResource[])
    .filter((p) => p.Properties.Roles.some((r) => r.Ref === role))
    .flatMap((p) => p.Properties.PolicyDocument.Statement);
}

/** Flattens a CloudFormation `Fn::Join` ARN to a comparable string. */
function arnText(resource: unknown): string {
  const join = (resource as { "Fn::Join"?: [string, unknown[]] })?.["Fn::Join"];
  if (!join) return JSON.stringify(resource);
  return join[1].map((part) => (typeof part === "string" ? part : "<ref>")).join(join[0]);
}

function lambdaByName(template: Template, name: string) {
  const fns = Object.values(template.findResources("AWS::Lambda::Function")) as Array<{
    Properties: { FunctionName?: string; Runtime: string; Role: unknown; Environment?: { Variables: Record<string, unknown> } };
  }>;
  return fns.find((f) => f.Properties.FunctionName === name);
}

describe("dashboard flag", () => {
  it("creates no dashboard resources when the dashboard is disabled", () => {
    const off = synth();
    expect(lambdaByName(off, "syncro-dashboard-api")).toBeUndefined();
    expect(Object.keys(off.findResources("AWS::IAM::Role")).filter((id) => id.includes("Dashboard"))).toEqual([]);
    expect(JSON.stringify(off.toJSON())).not.toContain("dashboard");
  });

  it("adds only the dashboard's own resources when enabled", () => {
    const off = synth().toJSON().Resources as Record<string, { Type: string }>;
    const on = synth({ dashboard: DASHBOARD_CONFIG }).toJSON().Resources as Record<string, { Type: string }>;
    const added = Object.keys(on).filter((id) => !(id in off));
    expect(added.every((id) => id.startsWith("Dashboard"))).toBe(true);
    // Existing resources are unchanged.
    for (const id of Object.keys(off)) expect(on[id]).toEqual(off[id]);
  });

  it("accepts the settings of the Deploy workflow", () => {
    const env = stepEnv(fs.readFileSync(path.resolve(__dirname, "../../.github/workflows/deploy.yml"), "utf8"), "CDK Synth")!;
    const dashboard = {
      githubAppClientId: env.GITHUB_APP_CLIENT_ID,
      githubAppSlug: env.GITHUB_APP_SLUG,
      logtoIssuer: env.LOGTO_ISSUER,
      logtoAlternateIssuer: env.LOGTO_ALTERNATE_ISSUER,
      logtoJwksUri: env.LOGTO_JWKS_URI,
      logtoSpaClientId: env.LOGTO_SPA_CLIENT_ID,
      corsOrigin: env.CORS_ORIGIN,
    };
    expect(() => synth({ githubAppId: env.GITHUB_APP_ID.replace(/"/g, ""), dashboard })).not.toThrow();
  });

  it("has the outputs the release check looks for", () => {
    const checks = (template: Template) => releaseChecks(Object.fromEntries(Object.keys(template.toJSON().Outputs).map((k) => [k, "https://x"])));
    expect(checks(synth())).toHaveLength(2);
    expect(checks(synth({ dashboard: DASHBOARD_CONFIG }))).toHaveLength(3);
  });

  it("refuses an invalid dashboard configuration without echoing values", () => {
    expect(() => synth({ dashboard: { ...DASHBOARD_CONFIG, corsOrigin: "*" } })).toThrow(/corsOrigin/);
    expect(() => synth({ dashboard: { ...DASHBOARD_CONFIG, corsOrigin: "http://localhost:5173" } })).toThrow(/corsOrigin/);
    expect(() => synth({ dashboard: { ...DASHBOARD_CONFIG, logtoIssuer: "http://tenant.logto.app/oidc" } })).toThrow(/logtoIssuer/);
    expect(() => synth({ dashboard: { ...DASHBOARD_CONFIG, logtoAlternateIssuer: "http://auth.example.com/oidc" } })).toThrow(
      /logtoAlternateIssuer/,
    );
  });

  it("passes a second Logto address to the dashboard only when there is one", () => {
    const withIssuer = (dashboard: typeof DASHBOARD_CONFIG) =>
      Object.values(synth({ dashboard }).findResources("AWS::Lambda::Function"))
        .map((f) => f.Properties.Environment?.Variables ?? {})
        .filter((v) => "LOGTO_ISSUER" in v || "LOGTO_ALTERNATE_ISSUER" in v);
    const logtoAlternateIssuer = "https://auth.example.com/oidc";
    expect(withIssuer(DASHBOARD_CONFIG)).toEqual([expect.not.objectContaining({ LOGTO_ALTERNATE_ISSUER: expect.anything() })]);
    expect(withIssuer({ ...DASHBOARD_CONFIG, logtoAlternateIssuer })).toEqual([
      expect.objectContaining({ LOGTO_ISSUER: DASHBOARD_CONFIG.logtoIssuer, LOGTO_ALTERNATE_ISSUER: logtoAlternateIssuer }),
    ]);
  });
});

describe("dashboard role", () => {
  const template = synth({ dashboard: DASHBOARD_CONFIG, secretsEpoch: "2026-11-18.1" });
  const role = roleId(template, "DashboardRole");
  const statements = statementsOf(template, role);
  const allows = statements.filter((s) => s.Effect === "Allow");
  const allowedActions = allows.flatMap(actionsOf);

  it("is the dashboard function's own role, with no managed policies", () => {
    const fn = lambdaByName(template, "syncro-dashboard-api")!;
    expect(fn.Properties.Role).toEqual({ "Fn::GetAtt": [role, "Arn"] });
    const r = template.findResources("AWS::IAM::Role")[role] as { Properties: { ManagedPolicyArns?: unknown } };
    expect(r.Properties.ManagedPolicyArns).toBeUndefined();
  });

  it("can put destination parameters and nothing else on the destination path", () => {
    const put = allows.filter((s) => actionsOf(s).includes("ssm:PutParameter"));
    expect(put).toHaveLength(1);
    expect(actionsOf(put[0])).toEqual(["ssm:PutParameter"]);
    expect(resourcesOf(put[0]).map(arnText)).toEqual([
      `arn:<ref>:ssm:ap-southeast-2:123456789012:parameter${DASHBOARD_DESTINATION_PARAM_PATTERN}`,
    ]);
  });

  it("can read only its own OAuth client secret", () => {
    const get = allows.filter((s) => actionsOf(s).includes("ssm:GetParameter"));
    expect(get).toHaveLength(1);
    expect(actionsOf(get[0])).toEqual(["ssm:GetParameter"]);
    expect(resourcesOf(get[0]).map(arnText)).toEqual([
      `arn:<ref>:ssm:ap-southeast-2:123456789012:parameter${DASHBOARD_PARAMS.githubOAuthClientSecret}`,
    ]);
  });

  it("has exactly those two SSM permissions: no reads, history, describe or wildcards", () => {
    expect(allowedActions.filter((a) => a.startsWith("ssm:")).sort()).toEqual(["ssm:GetParameter", "ssm:PutParameter"]);
    for (const a of ["ssm:GetParameters", "ssm:GetParameterHistory", "ssm:GetParametersByPath", "ssm:DescribeParameters", "ssm:*"]) {
      expect(allowedActions).not.toContain(a);
    }
  });

  it("has no access to the sender's secrets", () => {
    expect(JSON.stringify(statements)).not.toContain("/sender/");
  });

  it("has no KMS, Lambda or CloudFormation permissions and no customer-managed key exists", () => {
    expect(allowedActions.filter((a) => /^(kms|lambda|cloudformation):/i.test(a))).toEqual([]);
    template.resourceCountIs("AWS::KMS::Key", 0);
    template.resourceCountIs("AWS::KMS::Alias", 0);
  });

  it("never grants an action or resource wildcard", () => {
    for (const s of allows) {
      expect(actionsOf(s).some((a) => a === "*" || a.endsWith(":*"))).toBe(false);
      expect(resourcesOf(s)).not.toContain("*");
    }
  });

  it("uses explicit DynamoDB actions on the table and its indexes, never Scan", () => {
    const ddb = allows.filter((s) => actionsOf(s).some((a) => a.startsWith("dynamodb:")));
    expect(ddb).toHaveLength(1);
    expect([...actionsOf(ddb[0])].sort()).toEqual([...DASHBOARD_DYNAMODB_ACTIONS].sort());
    expect(allowedActions).not.toContain("dynamodb:Scan");
    expect(JSON.stringify(ddb[0].Resource)).toContain("/index/*");
  });

  it("explicitly denies Scan and every access to legacy DESTINATION# items", () => {
    const denies = statements.filter((s) => s.Effect === "Deny");
    expect(denies.some((s) => actionsOf(s).includes("dynamodb:Scan") && s.Condition === undefined)).toBe(true);
    const legacy = denies.find((s) => actionsOf(s).includes("dynamodb:*"));
    expect(legacy?.Condition).toEqual({ "ForAnyValue:StringLike": { "dynamodb:LeadingKeys": ["DESTINATION#*"] } });
  });

  it("writes only to its own log group", () => {
    const logs = allows.filter((s) => actionsOf(s).some((a) => a.startsWith("logs:")));
    expect(logs).toHaveLength(1);
    expect([...actionsOf(logs[0])].sort()).toEqual(["logs:CreateLogStream", "logs:PutLogEvents"]);
    expect(JSON.stringify(logs[0].Resource)).toContain("DashboardLogs");
  });

  it("runs on Node 24 with only non-secret settings that satisfy the dashboard env schema", () => {
    const fn = lambdaByName(template, "syncro-dashboard-api")!;
    expect(fn.Properties.Runtime).toBe("nodejs24.x");
    const env = fn.Properties.Environment!.Variables;
    const schemaKeys = Object.keys(dashboardEnvSchema.shape);
    for (const k of Object.keys(env)) expect(schemaKeys).toContain(k);
    const asStrings = Object.fromEntries(Object.entries(env).map(([k, v]) => [k, typeof v === "string" ? v : "syncro"]));
    expect(() => parseDashboardEnv(asStrings)).not.toThrow();
    const json = JSON.stringify(env);
    for (const p of SECRET_VALUE_PATTERNS) expect(json).not.toMatch(p);
  });
});

describe("dashboard KMS decrypt deny", () => {
  const template = synth({ dashboard: DASHBOARD_CONFIG });
  const statements = statementsOf(template, roleId(template, "DashboardRole"));
  const kms = statements.filter((s) => actionsOf(s).some((a) => a.toLowerCase().startsWith("kms:")));
  const CONTEXT_KEY = "kms:EncryptionContext:PARAMETER_ARN";

  /** IAM `StringLike`: `*` matches any run of characters (including `/`), `?` one character. */
  function stringLike(pattern: string, value: string): boolean {
    const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
    return new RegExp(`^${escaped}$`).test(value);
  }

  /** The deny's condition pattern, with the partition token resolved as in the commercial partition. */
  const denyPattern = () => {
    const condition = kms[0].Condition as { StringLike: Record<string, unknown> };
    return arnText(condition.StringLike[CONTEXT_KEY]).replace("<ref>", "aws");
  };
  const parameterArn = (name: string, region = "ap-southeast-2", account = "123456789012") =>
    `arn:aws:ssm:${region}:${account}:parameter${name}`;
  const destinationName = deriveDestinationParamName(
    "ws_11111111-1111-4111-8111-111111111111",
    "8c0e6f1a-2b3c-4d5e-8f90-a1b2c3d4e5f6",
    "/syncro/prod",
  );

  it("is the role's only KMS statement: a Deny on kms:Decrypt alone, scoped to this account's keys", () => {
    expect(kms).toHaveLength(1);
    expect(kms[0].Effect).toBe("Deny");
    expect(actionsOf(kms[0])).toEqual(["kms:Decrypt"]);
    expect(resourcesOf(kms[0]).map(arnText)).toEqual(["arn:<ref>:kms:ap-southeast-2:123456789012:key/*"]);
    expect(Object.keys(kms[0].Condition as object)).toEqual(["StringLike"]);
    expect(Object.keys((kms[0].Condition as { StringLike: object }).StringLike)).toEqual([CONTEXT_KEY]);
  });

  it("denies decrypting a destination parameter through Parameter Store", () => {
    expect(stringLike(denyPattern(), parameterArn(destinationName))).toBe(true);
  });

  it("does not catch the OAuth client secret or the sender's secrets", () => {
    expect(stringLike(denyPattern(), parameterArn(DASHBOARD_PARAMS.githubOAuthClientSecret))).toBe(false);
    expect(stringLike(denyPattern(), parameterArn("/syncro/prod/sender/github-app-private-key"))).toBe(false);
    expect(stringLike(denyPattern(), parameterArn("/syncro/prod/sender/github-webhook-secret"))).toBe(false);
  });

  it("does not catch unrelated encryption contexts", () => {
    for (const value of [
      parameterArn("/syncro/prod/ws/a/dest/b/other-secret"),
      parameterArn("/syncro/staging/ws/a/dest/b/discord-webhook-url"),
      parameterArn(destinationName, "us-east-1"),
      parameterArn(destinationName, "ap-southeast-2", "210987654321"),
      "arn:aws:secretsmanager:ap-southeast-2:123456789012:secret:discord-webhook-url",
      "",
    ]) {
      expect(stringLike(denyPattern(), value)).toBe(false);
    }
  });

  it("leaves encryption for writes untouched and grants no KMS permission", () => {
    const kmsActions = kms.flatMap(actionsOf);
    for (const a of ["kms:Encrypt", "kms:GenerateDataKey", "kms:GenerateDataKey*", "kms:ReEncrypt*", "kms:*", "*"]) {
      expect(kmsActions).not.toContain(a);
    }
    expect(statements.filter((s) => s.Effect === "Allow").flatMap(actionsOf).filter((a) => /^kms:/i.test(a))).toEqual([]);
  });
});

describe("dashboard HTTP API", () => {
  const template = synth({ dashboard: DASHBOARD_CONFIG });
  const routeKeys = DASHBOARD_ROUTES.map((r) => `${r.method} ${r.path}`);
  const THROTTLED = [
    "POST /api/me/bootstrap",
    "POST /api/workspaces/{workspaceId}/github/install-url",
    "POST /api/workspaces/{workspaceId}/github/claim",
    "POST /api/workspaces/{workspaceId}/github/authorize-url",
    "POST /api/workspaces/{workspaceId}/github/repo-listing",
    "POST /api/workspaces/{workspaceId}/destinations",
    "PATCH /api/workspaces/{workspaceId}/destinations/{destinationId}",
    "PUT /api/workspaces/{workspaceId}/destinations/{destinationId}/webhook",
  ];

  type StageProps = {
    StageName: string;
    AutoDeploy: boolean;
    DefaultRouteSettings: Record<string, unknown>;
    RouteSettings: Record<string, Record<string, unknown>>;
  };
  const stages = () =>
    Object.values(template.findResources("AWS::ApiGatewayV2::Stage")) as Array<{ Properties: StageProps; DependsOn?: string[] }>;

  it("is a separate HTTP API next to the unchanged webhook REST API", () => {
    template.resourceCountIs("AWS::ApiGatewayV2::Api", 1);
    template.resourceCountIs("AWS::ApiGateway::RestApi", 1);
    template.hasResourceProperties("AWS::ApiGatewayV2::Api", { Name: "syncro-dashboard-api", ProtocolType: "HTTP" });
  });

  it("allows CORS only from the dashboard origin, without credentials", () => {
    const api = Object.values(template.findResources("AWS::ApiGatewayV2::Api"))[0] as {
      Properties: { CorsConfiguration: unknown };
    };
    expect(api.Properties.CorsConfiguration).toEqual({
      AllowOrigins: ["https://syncro.vercel.app"],
      AllowCredentials: false,
      AllowHeaders: ["authorization", "content-type"],
      AllowMethods: ["GET", "POST", "PATCH", "PUT"],
      ExposeHeaders: ["retry-after"],
      MaxAge: 600,
    });
  });

  it("exposes exactly the 15 dashboard routes and no catch-all", () => {
    const keys = Object.values(template.findResources("AWS::ApiGatewayV2::Route")).map(
      (r) => (r as { Properties: { RouteKey: string } }).Properties.RouteKey,
    );
    expect(keys.sort()).toEqual([...routeKeys].sort());
    expect(keys).toHaveLength(15);
    expect(keys.some((k) => k === "$default" || k.startsWith("ANY ") || k.includes("{proxy+}"))).toBe(false);
  });

  it("sends every route to the dashboard function with payload format 2.0", () => {
    template.resourceCountIs("AWS::ApiGatewayV2::Integration", 1);
    template.hasResourceProperties("AWS::ApiGatewayV2::Integration", {
      IntegrationType: "AWS_PROXY",
      PayloadFormatVersion: "2.0",
    });
  });

  it("lets only this HTTP API invoke the dashboard function", () => {
    const perms = Object.values(template.findResources("AWS::Lambda::Permission")) as Array<{
      Properties: { FunctionName: unknown; Principal: string; SourceArn: unknown };
    }>;
    const [fn] = Object.keys(
      template.findResources("AWS::Lambda::Function", { Properties: { FunctionName: "syncro-dashboard-api" } }),
    );
    const dashboard = perms.filter((p) => JSON.stringify(p.Properties.FunctionName) === `{"Fn::GetAtt":["${fn}","Arn"]}`);
    expect(dashboard).toHaveLength(15);
    for (const p of dashboard) {
      expect(p.Properties.Principal).toBe("apigateway.amazonaws.com");
      expect(JSON.stringify(p.Properties.SourceArn)).toContain("DashboardHttpApi");
      expect(JSON.stringify(p.Properties.SourceArn)).not.toContain("SyncroApi");
    }
  });

  it("throttles the whole stage at 20 requests per second with a burst of 40", () => {
    const all = stages();
    expect(all).toHaveLength(1);
    expect(all[0].Properties.StageName).toBe("$default");
    expect(all[0].Properties.AutoDeploy).toBe(true);
    expect(all[0].Properties.DefaultRouteSettings).toEqual({ ThrottlingRateLimit: 20, ThrottlingBurstLimit: 40 });
  });

  it("throttles each expensive route at 10 requests per second with a burst of 20", () => {
    const settings = stages()[0].Properties.RouteSettings;
    expect(Object.keys(settings).sort()).toEqual([...THROTTLED].sort());
    for (const key of THROTTLED) {
      expect(settings[key]).toEqual({ ThrottlingRateLimit: 10, ThrottlingBurstLimit: 20 });
      expect(routeKeys).toContain(key);
    }
  });

  it("creates the stage after the routes its settings name", () => {
    const routeIds = Object.keys(template.findResources("AWS::ApiGatewayV2::Route"));
    const dependsOn = stages()[0].DependsOn ?? [];
    for (const id of routeIds) expect(dependsOn).toContain(id);
  });

  it("matches the application's route table", () => {
    expect(DASHBOARD_ROUTES.map((r) => ({ method: r.method, path: r.path, routeThrottle: r.routeThrottle }))).toEqual(
      ROUTES.map((r) => ({ method: r.method, path: r.path, routeThrottle: r.routeThrottle })),
    );
  });
});

describe("sender role with the dashboard enabled", () => {
  const template = synth({ dashboard: DASHBOARD_CONFIG });
  const statements = statementsOf(template, roleId(template, "SyncroHandlerServiceRole"));
  const actions = statements.flatMap(actionsOf);

  it("reads exactly its two secrets and destination parameters", () => {
    const ssm = statements.filter((s) => actionsOf(s).some((a) => a.startsWith("ssm:")));
    expect(ssm).toHaveLength(1);
    expect(actionsOf(ssm[0])).toEqual(["ssm:GetParameter"]);
    expect(resourcesOf(ssm[0]).map(arnText).sort()).toEqual(
      [
        "arn:<ref>:ssm:ap-southeast-2:123456789012:parameter/syncro/prod/sender/github-app-private-key",
        "arn:<ref>:ssm:ap-southeast-2:123456789012:parameter/syncro/prod/sender/github-webhook-secret",
        `arn:<ref>:ssm:ap-southeast-2:123456789012:parameter${DASHBOARD_DESTINATION_PARAM_PATTERN}`,
      ].sort(),
    );
  });

  it("can never write, delete or describe parameters, and has no KMS statement", () => {
    expect(actions.filter((a) => /^ssm:(Put|Delete|Label|AddTags|Describe|GetParameterHistory|GetParametersByPath|\*)/.test(a))).toEqual([]);
    expect(actions.filter((a) => a.startsWith("kms:"))).toEqual([]);
  });

  it("cannot read the dashboard's OAuth client secret", () => {
    expect(JSON.stringify(statements)).not.toContain("/dashboard/");
  });
});

describe("parameter names agree with the application", () => {
  it("derives destination names inside the IAM pattern and the OAuth name exactly", () => {
    expect(DASHBOARD_PARAMS).toEqual(dashboardParamNames("/syncro/prod"));
    const name = deriveDestinationParamName(
      "ws_11111111-1111-4111-8111-111111111111",
      "8c0e6f1a-2b3c-4d5e-8f90-a1b2c3d4e5f6",
      "/syncro/prod",
    );
    const pattern = new RegExp(`^${DASHBOARD_DESTINATION_PARAM_PATTERN.replace(/[.]/g, "\\.").replace(/\*/g, "[^/]+")}$`);
    expect(name).toMatch(pattern);
  });
});
