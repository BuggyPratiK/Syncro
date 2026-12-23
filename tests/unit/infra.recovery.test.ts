/** Webhook recovery infrastructure, on the synthesized template. Nothing touches AWS. */

import * as cdk from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { SyncroStack } from "../../infra/lib/syncro-stack";
import { parseRecoveryEnv } from "../../src/config/env";

const app = new cdk.App({ context: { "aws:cdk:bundling-stacks": [] } });
const template = Template.fromStack(
  new SyncroStack(app, "TestStack", {
    env: { account: "123456789012", region: "ap-southeast-2" },
    githubAppId: "123456",
    secretsEpoch: "2026-12-23.1",
  }),
);

const [[functionId, fn]] = Object.entries(
  template.findResources("AWS::Lambda::Function", { Properties: { FunctionName: "syncro-recovery" } }),
);

describe("webhook recovery", () => {
  it("runs every 10 minutes and can never overlap itself", () => {
    template.hasResourceProperties("AWS::Events::Rule", {
      ScheduleExpression: "rate(10 minutes)",
      State: "ENABLED",
      Targets: [{ Arn: { "Fn::GetAtt": [functionId, "Arn"] } }],
    });
    expect(fn.Properties.Timeout).toBeLessThan(600);
  });

  it("can only read the GitHub App's private key", () => {
    const policies = Object.entries(template.findResources("AWS::IAM::Policy")).filter(([id]) => id.startsWith("RecoveryFunction"));
    expect(policies).toHaveLength(1);
    const statements = policies[0][1].Properties.PolicyDocument.Statement;
    expect(statements).toHaveLength(1);
    expect(statements[0].Action).toBe("ssm:GetParameter");
    expect(JSON.stringify(statements[0].Resource)).toContain(":parameter/syncro/prod/sender/github-app-private-key");
    expect(JSON.stringify(statements[0].Resource)).not.toContain("*");
  });

  it("gets only non-secret settings that satisfy its schema", () => {
    const env = fn.Properties.Environment.Variables;
    expect(Object.keys(env).sort()).toEqual([
      "GITHUB_APP_ID",
      "GITHUB_APP_PRIVATE_KEY_PARAM",
      "LOG_LEVEL",
      "SECRETS_EPOCH",
      "SSM_PARAM_PREFIX",
    ]);
    expect(() => parseRecoveryEnv(env)).not.toThrow();
    expect(() => parseRecoveryEnv({ ...env, GITHUB_APP_PRIVATE_KEY_PARAM: "/syncro/prod/other" })).toThrow(
      "GITHUB_APP_PRIVATE_KEY_PARAM",
    );
  });

  it("notifies the operator when several runs in an hour fail", () => {
    const [topic] = Object.keys(template.findResources("AWS::SNS::Topic"));
    template.hasResourceProperties("AWS::CloudWatch::Alarm", {
      AlarmName: "syncro-recovery-failing",
      Namespace: "AWS/Lambda",
      MetricName: "Errors",
      Dimensions: [{ Name: "FunctionName", Value: { Ref: functionId } }],
      Period: 3600,
      Threshold: 3,
      AlarmActions: [{ Ref: topic }],
    });
  });
});

describe("daily check of organization administrators", () => {
  const [[checkId, check]] = Object.entries(
    template.findResources("AWS::Lambda::Function", { Properties: { FunctionName: "syncro-admin-check" } }),
  );

  it("runs once a day, with two retries", () => {
    template.hasResourceProperties("AWS::Events::Rule", {
      ScheduleExpression: "cron(15 3 * * ? *)",
      Targets: [{ Arn: { "Fn::GetAtt": [checkId, "Arn"] } }],
    });
    template.hasResourceProperties("AWS::Lambda::EventInvokeConfig", {
      FunctionName: { Ref: checkId },
      MaximumRetryAttempts: 2,
    });
  });

  it("can only read the App's key and read or update single items of the table", () => {
    const policies = Object.entries(template.findResources("AWS::IAM::Policy")).filter(([id]) => id.startsWith("RecoveryAdminCheck"));
    expect(policies).toHaveLength(1);
    const statements = policies[0][1].Properties.PolicyDocument.Statement as Array<{ Action: string | string[]; Resource: unknown }>;
    expect(statements.map((s) => s.Action)).toEqual(["ssm:GetParameter", ["dynamodb:GetItem", "dynamodb:UpdateItem"]]);
    expect(JSON.stringify(statements[0].Resource)).toContain(":parameter/syncro/prod/sender/github-app-private-key");
  });

  it("gets settings that satisfy its schema", () => {
    const env = check.Properties.Environment.Variables;
    // The table name is a CloudFormation reference here.
    expect(() => parseRecoveryEnv({ ...env, DYNAMODB_TABLE_NAME: "syncro" })).not.toThrow();
    expect(Object.keys(env)).toContain("DYNAMODB_TABLE_NAME");
  });

  it("notifies the operator when the check and both retries fail", () => {
    template.hasResourceProperties("AWS::CloudWatch::Alarm", {
      AlarmName: "syncro-admin-check-failing",
      MetricName: "Errors",
      Dimensions: [{ Name: "FunctionName", Value: { Ref: checkId } }],
      Threshold: 3,
    });
  });
});
