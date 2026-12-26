/**
 * Flood guard for the public webhook API.
 *
 * AWS has no hard spending limit, and unsigned requests are billed like real
 * ones. Two alarms on the request count bound what a long flood can cost:
 * - after one busy hour the operator is notified;
 * - after three busy hours in a row the API is shut off as well.
 *
 * The delay is deliberate. Shutting off on a short burst would let anyone stop
 * all notifications with little effort, while the stage throttle already keeps
 * three hours of flooding very cheap.
 *
 * The operator subscribes an e-mail address to the topic by hand, so no
 * address appears in the code or the template.
 */

import * as cdk from "aws-cdk-lib";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import * as actions from "aws-cdk-lib/aws-cloudwatch-actions";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as destinations from "aws-cdk-lib/aws-lambda-destinations";
import * as lambdaNodejs from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import * as sns from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";

/** An hour averaging one request per second, half the stage throttle. */
export const FLOOD_REQUESTS_PER_HOUR = 3600;

/** Busy hours in a row before the API is shut off. */
export const FLOOD_HOURS_BEFORE_SHUTOFF = 3;

export class WebhookFloodGuard extends Construct {
  /** Operator alerts, also used by other alarms. */
  public readonly alerts: sns.Topic;

  constructor(scope: Construct, id: string, props: { api: apigateway.RestApi }) {
    super(scope, id);
    const { api } = props;
    const stage = api.deploymentStage;

    const topic = new sns.Topic(this, "Alerts", {
      topicName: "syncro-alerts",
      displayName: "Syncro alerts",
    });
    this.alerts = topic;

    const logGroup = new logs.LogGroup(this, "Logs", {
      logGroupName: "/syncro/webhook-off-switch",
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    const offSwitch = new lambdaNodejs.NodejsFunction(this, "OffSwitch", {
      functionName: "syncro-webhook-off-switch",
      runtime: lambda.Runtime.NODEJS_24_X,
      entry: "src/ops/webhook-off-switch.ts",
      handler: "handler",
      memorySize: 256,
      timeout: cdk.Duration.seconds(60),
      logGroup,
      bundling: { minify: true, sourceMap: true, target: "node24", bundleAwsSDK: true },
      environment: { REST_API_ID: api.restApiId, STAGE_NAME: stage.stageName },
      // Tells the operator if the API could not be shut off after all retries.
      onFailure: new destinations.SnsDestination(topic),
    });
    // Limited to changing this one stage.
    offSwitch.addToRolePolicy(
      new iam.PolicyStatement({
        sid: "ShutOffWebhookStage",
        actions: ["apigateway:PATCH"],
        resources: [
          cdk.Stack.of(this).formatArn({
            service: "apigateway",
            account: "",
            resource: "/restapis",
            resourceName: `${api.restApiId}/stages/${stage.stageName}`,
          }),
        ],
      }),
    );

    const requests = api.metricCount({ statistic: "Sum", period: cdk.Duration.hours(1) });
    const alarmDefaults = {
      metric: requests,
      threshold: FLOOD_REQUESTS_PER_HOUR,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    };

    const busy = new cloudwatch.Alarm(this, "BusyAlarm", {
      ...alarmDefaults,
      alarmName: "syncro-webhook-api-busy",
      alarmDescription:
        "The webhook API had far more requests than normal in the last hour. If this continues, it is shut off automatically.",
      evaluationPeriods: 1,
    });
    busy.addAlarmAction(new actions.SnsAction(topic));

    const flood = new cloudwatch.Alarm(this, "FloodAlarm", {
      ...alarmDefaults,
      alarmName: "syncro-webhook-api-flood",
      alarmDescription:
        "The webhook API is being flooded and is shut off: no notifications are sent. See docs/operations.md, section 'Request floods', to turn it back on.",
      evaluationPeriods: FLOOD_HOURS_BEFORE_SHUTOFF,
    });
    flood.addAlarmAction(new actions.LambdaAction(offSwitch), new actions.SnsAction(topic));
  }
}
