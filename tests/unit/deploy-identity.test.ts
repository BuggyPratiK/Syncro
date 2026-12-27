/**
 * The limits for deployments (`infra/deploy-identity.yaml`), and whether the
 * stack fits inside them. A mismatch would otherwise show up only as a failed
 * deployment, or as a function that cannot reach its data in production.
 */

import * as path from "path";
import * as cdk from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { CfnInclude } from "aws-cdk-lib/cloudformation-include";
import { PERMISSIONS_BOUNDARY_NAME, SyncroStack } from "../../infra/lib/syncro-stack";

const ACCOUNT = "123456789012";
const REGION = "ap-southeast-2";
const env = { account: ACCOUNT, region: REGION };

interface Statement {
  Sid?: string;
  Effect: string;
  Action: string | string[];
  Resource: unknown;
  Condition?: Record<string, Record<string, unknown>>;
}
interface Resource {
  Type: string;
  Properties: Record<string, any>;
}
type Resources = Record<string, Resource>;

const list = <T>(value: T | T[]): T[] => (Array.isArray(value) ? value : [value]);

function identityResources(): Resources {
  const stack = new cdk.Stack(new cdk.App(), "Identity", { env });
  new CfnInclude(stack, "Template", { templateFile: path.resolve(__dirname, "../../infra/deploy-identity.yaml") });
  return Template.fromStack(stack).toJSON().Resources as Resources;
}

function stackResources(): Resources {
  const app = new cdk.App({ context: { "aws:cdk:bundling-stacks": [] } });
  const stack = new SyncroStack(app, "SyncroStack", {
    env,
    githubAppId: "123456",
    dashboard: {
      githubAppClientId: "Iv23liTestClient01",
      githubAppSlug: "syncro-test",
      logtoIssuer: "https://tenant.logto.app/oidc",
      logtoJwksUri: "https://tenant.logto.app/oidc/jwks",
      logtoSpaClientId: "spaclientid01",
      corsOrigin: "https://syncro.example",
    },
  });
  return Template.fromStack(stack).toJSON().Resources as Resources;
}

/** The ARN of a stack resource that is referred to by `Ref` or `Fn::GetAtt`. */
function arnOf(resource: Resource): string {
  const p = resource.Properties;
  switch (resource.Type) {
    case "AWS::DynamoDB::Table":
      return `arn:aws:dynamodb:${REGION}:${ACCOUNT}:table/${p.TableName}`;
    case "AWS::Lambda::Function":
      return `arn:aws:lambda:${REGION}:${ACCOUNT}:function:${p.FunctionName}`;
    case "AWS::Logs::LogGroup":
      return `arn:aws:logs:${REGION}:${ACCOUNT}:log-group:${p.LogGroupName}:*`;
    case "AWS::SNS::Topic":
      return `arn:aws:sns:${REGION}:${ACCOUNT}:${p.TopicName}`;
    case "AWS::ApiGateway::Stage":
      return String(p.StageName);
    default:
      return "generated-id";
  }
}

/** Resolves the few intrinsic functions these templates use. */
function resolve(value: any, resources: Resources): any {
  if (Array.isArray(value)) return value.map((v) => resolve(v, resources));
  if (value === null || typeof value !== "object") return value;
  const refs: Record<string, string> = { "AWS::Partition": "aws", "AWS::Region": REGION, "AWS::AccountId": ACCOUNT };
  const ref = (id: string): string => refs[id] ?? arnOf(resources[id]);
  if ("Ref" in value) return ref(value.Ref);
  if ("Fn::GetAtt" in value) return ref(value["Fn::GetAtt"][0]);
  if ("Fn::Join" in value) return value["Fn::Join"][1].map((v: any) => resolve(v, resources)).join(value["Fn::Join"][0]);
  if ("Fn::Sub" in value) return String(value["Fn::Sub"]).replace(/\$\{([^}]+)\}/g, (_m, id: string) => ref(id));
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolve(v, resources)]));
}

const matches = (pattern: string, value: string) =>
  new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`, "i").test(value);

const allows = (statements: Statement[], action: string, resource: string) =>
  statements.some(
    (s) =>
      s.Effect === "Allow" &&
      list(s.Action).some((a) => matches(a, action)) &&
      list(s.Resource as string | string[]).some((r) => matches(r, resource)),
  );

const identity = identityResources();
const stack = stackResources();
const statementsOf = (id: string): Statement[] => resolve(identity[id].Properties.PolicyDocument.Statement, identity);
const boundary = statementsOf("PermissionsBoundary");
const execution = statementsOf("ExecutionPolicy");
const ofType = (type: string) => Object.entries(stack).filter(([, r]) => r.Type === type);

describe("who may deploy", () => {
  const role = identity.DeployRole.Properties;

  it("is only the production environment of this repository, on main", () => {
    const [statement, ...others] = role.AssumeRolePolicyDocument.Statement;
    expect(others).toEqual([]);
    expect(statement.Action).toBe("sts:AssumeRoleWithWebIdentity");
    const { StringEquals, ...looser } = statement.Condition;
    expect(looser).toEqual({});
    expect(StringEquals).toEqual({
      "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
      "token.actions.githubusercontent.com:sub": { "Fn::Sub": "repo:${GitHubRepository}:environment:production" },
      "token.actions.githubusercontent.com:ref": "refs/heads/main",
    });
  });

  it("can do nothing except hand over to the two CDK deploy roles", () => {
    expect(role.ManagedPolicyArns).toBeUndefined();
    const statements: Statement[] = role.Policies.flatMap((p: any) => resolve(p.PolicyDocument.Statement, identity));
    expect(statements.flatMap((s) => list(s.Action))).toEqual(["sts:AssumeRole"]);
    expect(statements.flatMap((s) => list(s.Resource as string[]))).toEqual([
      `arn:aws:iam::${ACCOUNT}:role/cdk-hnb659fds-deploy-role-${ACCOUNT}-${REGION}`,
      `arn:aws:iam::${ACCOUNT}:role/cdk-hnb659fds-file-publishing-role-${ACCOUNT}-${REGION}`,
    ]);
  });
});

describe("what a deployment may change", () => {
  it("gives permissions only to the stack's own roles, and only under the boundary", () => {
    const granting = ["iam:CreateRole", "iam:PutRolePolicy", "iam:AttachRolePolicy", "iam:PutRolePermissionsBoundary"];
    for (const action of granting) {
      const statements = execution.filter((s) => list(s.Action).some((a) => matches(a, action)));
      expect(statements).toHaveLength(1);
      expect(statements[0].Resource).toBe(`arn:aws:iam::${ACCOUNT}:role/SyncroStack-*`);
    }
    const [source] = (identity.ExecutionPolicy.Properties.PolicyDocument.Statement as Statement[]).filter((s) =>
      list(s.Action).includes("iam:CreateRole"),
    );
    expect(source.Condition).toEqual({ StringEquals: { "iam:PermissionsBoundary": { Ref: "PermissionsBoundary" } } });
  });

  it.each([
    ["iam:DeleteRolePermissionsBoundary", `arn:aws:iam::${ACCOUNT}:role/SyncroStack-x`],
    ["iam:PutRolePolicy", `arn:aws:iam::${ACCOUNT}:role/syncro-github-deploy`],
    ["iam:PutRolePolicy", `arn:aws:iam::${ACCOUNT}:role/cdk-hnb659fds-cfn-exec-role-${ACCOUNT}-${REGION}`],
    ["iam:CreatePolicyVersion", `arn:aws:iam::${ACCOUNT}:policy/${PERMISSIONS_BOUNDARY_NAME}`],
    ["iam:CreateUser", `arn:aws:iam::${ACCOUNT}:user/x`],
    ["dynamodb:DeleteTable", `arn:aws:dynamodb:${REGION}:${ACCOUNT}:table/syncro`],
    ["dynamodb:GetItem", `arn:aws:dynamodb:${REGION}:${ACCOUNT}:table/syncro`],
    ["dynamodb:PutResourcePolicy", `arn:aws:dynamodb:${REGION}:${ACCOUNT}:table/syncro`],
    ["ssm:GetParameter", `arn:aws:ssm:${REGION}:${ACCOUNT}:parameter/syncro/prod/sender/github-webhook-secret`],
    ["lambda:UpdateFunctionCode", `arn:aws:lambda:${REGION}:${ACCOUNT}:function:other`],
  ])("cannot %s on %s", (action, resource) => {
    expect(allows(execution, action, resource)).toBe(false);
  });

  it("uses '*' as the resource only for reading", () => {
    const actions = execution.filter((s) => list(s.Resource).includes("*")).flatMap((s) => list(s.Action));
    expect(actions.length).toBeGreaterThan(0);
    expect(actions.filter((a) => !/^[a-z]+:(Describe|Get)[A-Za-z]+$/.test(a))).toEqual([]);
  });

  it("knows every kind of resource in the stack", () => {
    // A new resource type needs its permissions added to the execution policy, then its name here.
    const known = [
      "AWS::ApiGateway::Account",
      "AWS::ApiGateway::Deployment",
      "AWS::ApiGateway::Method",
      "AWS::ApiGateway::Resource",
      "AWS::ApiGateway::RestApi",
      "AWS::ApiGateway::Stage",
      "AWS::ApiGatewayV2::Api",
      "AWS::ApiGatewayV2::Integration",
      "AWS::ApiGatewayV2::Route",
      "AWS::ApiGatewayV2::Stage",
      "AWS::CloudWatch::Alarm",
      "AWS::DynamoDB::Table",
      "AWS::Events::Rule",
      "AWS::IAM::Policy",
      "AWS::IAM::Role",
      "AWS::Lambda::EventInvokeConfig",
      "AWS::Lambda::Function",
      "AWS::Lambda::Permission",
      "AWS::Logs::LogGroup",
      "AWS::SNS::Topic",
    ];
    expect([...new Set(Object.values(stack).map((r) => r.Type))].sort()).toEqual(known);
  });

  it("may tag API stages, which CloudFormation does when it creates one", () => {
    for (const path of ["/apis/a1b2c3/stages", "/apis/a1b2c3/stages/$default", "/restapis/a1b2c3/stages/v1"]) {
      expect(allows(execution, "apigateway:TagResource", `arn:aws:apigateway:${REGION}::${path}`)).toBe(true);
    }
  });

  it("covers the names of the stack's resources", () => {
    const alarmArn = (name: string) => `arn:aws:cloudwatch:${REGION}:${ACCOUNT}:alarm:${name}`;
    const targets: Array<[string, string]> = [
      ...ofType("AWS::Lambda::Function").map(([, r]): [string, string] => ["lambda:CreateFunction", arnOf(r)]),
      ...ofType("AWS::Logs::LogGroup").map(([, r]): [string, string] => ["logs:CreateLogGroup", arnOf(r)]),
      ...ofType("AWS::SNS::Topic").map(([, r]): [string, string] => ["sns:CreateTopic", arnOf(r)]),
      ...ofType("AWS::DynamoDB::Table").map(([, r]): [string, string] => ["dynamodb:UpdateTable", arnOf(r)]),
      ...ofType("AWS::CloudWatch::Alarm").map(([, r]): [string, string] => ["cloudwatch:PutMetricAlarm", alarmArn(r.Properties.AlarmName)]),
    ];
    expect(targets.length).toBeGreaterThan(20);
    expect(targets.filter(([action, arn]) => !allows(execution, action, arn))).toEqual([]);
    // These get generated names that start with the stack's name.
    for (const type of ["AWS::IAM::Role", "AWS::Events::Rule"]) {
      expect(ofType(type).filter(([, r]) => r.Properties.RoleName ?? r.Properties.Name)).toEqual([]);
    }
  });
});

describe("permissions boundary", () => {
  const roles = ofType("AWS::IAM::Role");

  it("is on every role of the stack", () => {
    expect(identity.PermissionsBoundary.Properties.ManagedPolicyName).toBe(PERMISSIONS_BOUNDARY_NAME);
    expect(roles.length).toBeGreaterThan(5);
    for (const [, role] of roles) {
      expect(resolve(role.Properties.PermissionsBoundary, stack)).toBe(`arn:aws:iam::${ACCOUNT}:policy/${PERMISSIONS_BOUNDARY_NAME}`);
    }
  });

  it("leaves every permission the roles are given", () => {
    const granted = ofType("AWS::IAM::Policy").flatMap(([id, policy]) =>
      (resolve(policy.Properties.PolicyDocument.Statement, stack) as Statement[])
        .filter((s) => s.Effect === "Allow")
        .flatMap((s) => list(s.Action).flatMap((action) => list(s.Resource as string | string[]).map((resource) => ({ id, action, resource })))),
    );
    expect(granted.length).toBeGreaterThan(20);
    expect(granted.filter(({ action, resource }) => !allows(boundary, action, resource))).toEqual([]);
  });

  it("lets the functions use the AWS-managed keys behind their settings, data and secrets", () => {
    for (const action of ["kms:Decrypt", "kms:Encrypt", "kms:GenerateDataKey", "kms:GenerateDataKeyWithoutPlaintext"]) {
      expect(allows(boundary, action, `arn:aws:kms:${REGION}:${ACCOUNT}:key/any`)).toBe(true);
    }
  });

  it("leaves out account administration, table management and reading the whole table", () => {
    const actions = boundary.flatMap((s) => list(s.Action));
    expect(actions.filter((a) => /^(iam|sts|organizations|cloudformation|lambda):|\*$/.test(a))).toEqual(["kms:GenerateDataKey*"]);
    expect(actions).not.toContain("dynamodb:Scan");
    expect(actions).not.toContain("dynamodb:DeleteTable");
  });
});
