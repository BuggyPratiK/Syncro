/** Dashboard flood guard, on the synthesized template. Nothing touches AWS. */

import * as cdk from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { DASHBOARD_ROUTE_THROTTLE, DASHBOARD_STAGE_THROTTLE } from "../../infra/lib/dashboard";
import { DASHBOARD_FLOOD_REQUESTS_PER_HOUR } from "../../infra/lib/dashboard-flood-guard";
import { SURGE_REQUESTS_PER_5_MINUTES } from "../../infra/lib/flood-guard";
import { SyncroStack } from "../../infra/lib/syncro-stack";

const app = new cdk.App({ context: { "aws:cdk:bundling-stacks": [] } });
const template = Template.fromStack(
  new SyncroStack(app, "TestStack", {
    env: { account: "123456789012", region: "ap-southeast-2" },
    githubAppId: "123456",
    dashboard: {
      githubAppClientId: "Iv23liTestClient01",
      githubAppSlug: "syncro-test",
      logtoIssuer: "https://tenant.logto.app/oidc",
      logtoJwksUri: "https://tenant.logto.app/oidc/jwks",
      logtoSpaClientId: "spaclientid01",
      corsOrigin: "https://syncro.example.com",
    },
  }),
);

const onlyId = (type: string, props: object = {}): string => {
  const ids = Object.keys(template.findResources(type, { Properties: props }));
  expect(ids).toHaveLength(1);
  return ids[0];
};
const api = onlyId("AWS::ApiGatewayV2::Api");
const topic = onlyId("AWS::SNS::Topic");
const offSwitch = onlyId("AWS::Lambda::Function", { FunctionName: "syncro-dashboard-off-switch" });

const requests = {
  Namespace: "AWS/ApiGateway",
  MetricName: "Count",
  Statistic: "Sum",
  Dimensions: [{ Name: "ApiId", Value: { Ref: api } }],
  ComparisonOperator: "GreaterThanOrEqualToThreshold",
  TreatMissingData: "notBreaching",
};
const notify = { Ref: topic };
const shutOff = { "Fn::GetAtt": [offSwitch, "Arn"] };

describe("dashboard flood guard", () => {
  it.each([
    ["only notifies after one busy hour", "busy", 3600, 18_000, 1, [notify]],
    ["shuts the API off after three busy hours in a row", "flood", 3600, 18_000, 3, [shutOff, notify]],
    ["shuts the API off at once during an attack-sized surge", "surge", 300, 300_000, 1, [shutOff, notify]],
  ])("%s", (_label, name, Period, Threshold, EvaluationPeriods, AlarmActions) => {
    template.hasResourceProperties("AWS::CloudWatch::Alarm", {
      ...requests,
      AlarmName: `syncro-dashboard-api-${name}`,
      Period,
      Threshold,
      EvaluationPeriods,
      AlarmActions,
    });
  });

  it("notices a flood that the tightest route throttle holds back", () => {
    const tightest = Math.min(DASHBOARD_ROUTE_THROTTLE.rateLimit, DASHBOARD_STAGE_THROTTLE.rateLimit);
    expect(DASHBOARD_FLOOD_REQUESTS_PER_HOUR).toBeLessThanOrEqual((tightest * 3600) / 2);
  });

  it("does not take traffic that the stage throttle lets through for a surge", () => {
    expect(SURGE_REQUESTS_PER_5_MINUTES / 300).toBeGreaterThanOrEqual(DASHBOARD_STAGE_THROTTLE.rateLimit * 50);
  });

  it("closes every way in: the default endpoint is the API's only address", () => {
    // The off switch disables only that endpoint; a custom domain would stay open.
    template.resourceCountIs("AWS::ApiGatewayV2::DomainName", 0);
    template.resourceCountIs("AWS::ApiGatewayV2::ApiMapping", 0);
    // Without automatic deployment, the change would wait for the next deployment.
    template.hasResourceProperties("AWS::ApiGatewayV2::Stage", { ApiId: { Ref: api }, AutoDeploy: true });
    template.hasResourceProperties("AWS::Lambda::Function", {
      FunctionName: "syncro-dashboard-off-switch",
      Environment: { Variables: { API_ID: { Ref: api } } },
    });
  });

  it("lets the off switch change only this API and publish only to the topic", () => {
    const policies = Object.entries(template.findResources("AWS::IAM::Policy")).filter(([id]) =>
      id.startsWith("DashboardFloodGuard"),
    );
    expect(policies).toHaveLength(1);
    expect(policies[0][1].Properties.PolicyDocument.Statement).toEqual([
      { Effect: "Allow", Action: "sns:Publish", Resource: notify },
      {
        Sid: "ShutOffDashboardApi",
        Effect: "Allow",
        Action: "apigateway:PATCH",
        Resource: {
          "Fn::Join": ["", ["arn:", { Ref: "AWS::Partition" }, ":apigateway:ap-southeast-2::/apis/", { Ref: api }]],
        },
      },
    ]);
  });

  it("notifies the operator when the off switch itself fails", () => {
    template.hasResourceProperties("AWS::Lambda::EventInvokeConfig", {
      FunctionName: { Ref: offSwitch },
      DestinationConfig: { OnFailure: { Destination: notify } },
    });
  });

  it("stays within CloudWatch's 10 free alarms together with all other alarms", () => {
    expect(Object.keys(template.findResources("AWS::CloudWatch::Alarm")).length).toBeLessThanOrEqual(10);
  });
});
