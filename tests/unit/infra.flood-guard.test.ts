/** Flood guard infrastructure, on the synthesized template. Nothing touches AWS. */

import * as cdk from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { SyncroStack, WEBHOOK_STAGE_THROTTLE } from "../../infra/lib/syncro-stack";
import { SURGE_REQUESTS_PER_5_MINUTES } from "../../infra/lib/flood-guard";
import { FLOOD_REQUESTS_PER_HOUR } from "../../infra/lib/webhook-flood-guard";

const app = new cdk.App({ context: { "aws:cdk:bundling-stacks": [] } });
const template = Template.fromStack(
  new SyncroStack(app, "TestStack", {
    env: { account: "123456789012", region: "ap-southeast-2" },
    githubAppId: "123456",
  }),
);

const onlyId = (type: string, props: object): string => {
  const ids = Object.keys(template.findResources(type, { Properties: props }));
  expect(ids).toHaveLength(1);
  return ids[0];
};
const topic = onlyId("AWS::SNS::Topic", { TopicName: "syncro-alerts" });
const offSwitch = onlyId("AWS::Lambda::Function", { FunctionName: "syncro-webhook-off-switch" });

const hourlyRequests = {
  Namespace: "AWS/ApiGateway",
  MetricName: "Count",
  Statistic: "Sum",
  Period: 3600,
  Dimensions: [{ Name: "ApiName", Value: "syncro-api" }],
  Threshold: 3600,
  ComparisonOperator: "GreaterThanOrEqualToThreshold",
  TreatMissingData: "notBreaching",
};

describe("webhook flood guard", () => {
  it("only notifies after one busy hour", () => {
    template.hasResourceProperties("AWS::CloudWatch::Alarm", {
      ...hourlyRequests,
      AlarmName: "syncro-webhook-api-busy",
      EvaluationPeriods: 1,
      AlarmActions: [{ Ref: topic }],
    });
  });

  it("shuts the API off and notifies after three busy hours in a row", () => {
    template.hasResourceProperties("AWS::CloudWatch::Alarm", {
      ...hourlyRequests,
      AlarmName: "syncro-webhook-api-flood",
      EvaluationPeriods: 3,
      AlarmActions: [{ "Fn::GetAtt": [offSwitch, "Arn"] }, { Ref: topic }],
    });
  });

  it("can be reached: a flood at the stage throttle passes the alarm threshold", () => {
    expect(WEBHOOK_STAGE_THROTTLE.rateLimit * 3600).toBeGreaterThan(FLOOD_REQUESTS_PER_HOUR);
  });

  it("shuts the API off at once at a rate far above anything the throttle lets through", () => {
    template.hasResourceProperties("AWS::CloudWatch::Alarm", {
      ...hourlyRequests,
      AlarmName: "syncro-webhook-api-surge",
      Period: 300,
      Threshold: 300_000,
      EvaluationPeriods: 1,
      AlarmActions: [{ "Fn::GetAtt": [offSwitch, "Arn"] }, { Ref: topic }],
    });
    expect(SURGE_REQUESTS_PER_5_MINUTES / 300).toBeGreaterThan(WEBHOOK_STAGE_THROTTLE.rateLimit * 50);
  });

  it("lets only these alarms run the off switch", () => {
    const alarms = ["syncro-webhook-api-flood", "syncro-webhook-api-surge"].map((AlarmName) =>
      onlyId("AWS::CloudWatch::Alarm", { AlarmName }),
    );
    const permissions = Object.values(
      template.findResources("AWS::Lambda::Permission", {
        Properties: { FunctionName: { "Fn::GetAtt": [offSwitch, "Arn"] } },
      }),
    ).map((p) => p.Properties as { Principal: string; SourceArn: unknown });
    expect(permissions.map((p) => p.Principal)).toEqual(alarms.map(() => "lambda.alarms.cloudwatch.amazonaws.com"));
    expect(permissions.map((p) => p.SourceArn)).toEqual(
      expect.arrayContaining(alarms.map((id) => ({ "Fn::GetAtt": [id, "Arn"] }))),
    );
  });

  it("keeps the topic that the operator's e-mail address is subscribed to", () => {
    // CloudFormation replaces a resource whose logical ID changes, and the subscription with it.
    expect(topic).toBe("FloodGuardAlertsF55D7DDD");
  });

  it("notifies the operator when the off switch itself fails", () => {
    template.hasResourceProperties("AWS::Lambda::EventInvokeConfig", {
      FunctionName: { Ref: offSwitch },
      DestinationConfig: { OnFailure: { Destination: { Ref: topic } } },
    });
  });

  it("lets the off switch change only the webhook stage and publish only to the topic", () => {
    const policies = Object.entries(template.findResources("AWS::IAM::Policy")).filter(([id]) =>
      id.includes("OffSwitch"),
    );
    expect(policies).toHaveLength(1);
    const statements = policies[0][1].Properties.PolicyDocument.Statement as Array<{
      Action: string;
      Resource: unknown;
    }>;
    expect(statements.map((s) => s.Action).sort()).toEqual(["apigateway:PATCH", "sns:Publish"]);
    const patch = JSON.stringify(statements.find((s) => s.Action === "apigateway:PATCH")!.Resource);
    expect(patch).toContain(":apigateway:ap-southeast-2::/restapis/");
    expect(patch).toContain("/stages/");
    expect(patch).not.toContain('"*"');
  });

  it("stays within CloudWatch's 10 free alarms and puts no e-mail address in the template", () => {
    const alarms = Object.keys(template.findResources("AWS::CloudWatch::Alarm"));
    expect(alarms.length).toBeLessThanOrEqual(10);
    template.resourceCountIs("AWS::SNS::Subscription", 0);
  });
});
