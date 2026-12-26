/**
 * Flood guard shared by the public APIs.
 *
 * AWS has no hard spending limit, and requests are billed whoever sends them.
 * Alarms on the request count bound what a flood can cost:
 * - after one busy hour the operator is notified;
 * - after three busy hours in a row the API is shut off as well;
 * - after five minutes at a rate only an attack reaches, it is shut off at once.
 *
 * The three-hour delay is deliberate. Shutting off on a short burst would let
 * anyone take an API down with little effort, while the stage throttle already
 * keeps three hours of flooding cheap. The fast alarm covers what the throttle
 * may not: AWS does not document whether requests that match no route are
 * throttled or free, and at the account's top rate they could be expensive.
 */

import * as cdk from "aws-cdk-lib";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import * as actions from "aws-cdk-lib/aws-cloudwatch-actions";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as destinations from "aws-cdk-lib/aws-lambda-destinations";
import * as lambdaNodejs from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import * as sns from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";

/** Busy hours in a row before an API is shut off. */
export const FLOOD_HOURS_BEFORE_SHUTOFF = 3;

/** An average of 1,000 requests per second, at least 50 times either stage throttle. */
export const SURGE_REQUESTS_PER_5_MINUTES = 300_000;

export interface FloodGuardProps {
  /** Part of every resource name, as in `syncro-<name>-api-busy`. */
  name: "webhook" | "dashboard";
  /** What users notice while the API is off, for the alarm text. */
  effect: string;
  /** Number of requests to the API within `period`. */
  requests: (period: cdk.Duration) => cloudwatch.Metric;
  /** Requests that make an hour a busy one. */
  requestsPerHour: number;
  /** The only permission the off switch gets, apart from its own logs and alerts. */
  shutOffPermission: iam.PolicyStatement;
  /** Tells the off switch which API to shut off. */
  environment: Record<string, string>;
  alerts: sns.ITopic;
}

/** Creates the off switch (`src/ops/<name>-off-switch.ts`) and its alarms in `scope`. */
export function addFloodGuard(scope: Construct, props: FloodGuardProps): void {
  const { name, alerts } = props;

  const logGroup = new logs.LogGroup(scope, "Logs", {
    logGroupName: `/syncro/${name}-off-switch`,
    retention: logs.RetentionDays.ONE_MONTH,
    removalPolicy: cdk.RemovalPolicy.DESTROY,
  });

  const offSwitch = new lambdaNodejs.NodejsFunction(scope, "OffSwitch", {
    functionName: `syncro-${name}-off-switch`,
    runtime: lambda.Runtime.NODEJS_24_X,
    entry: `src/ops/${name}-off-switch.ts`,
    handler: "handler",
    memorySize: 256,
    timeout: cdk.Duration.seconds(60),
    logGroup,
    bundling: { minify: true, sourceMap: true, target: "node24", bundleAwsSDK: true },
    environment: props.environment,
    // Tells the operator if the API could not be shut off after all retries.
    onFailure: new destinations.SnsDestination(alerts),
  });
  offSwitch.addToRolePolicy(props.shutOffPermission);

  const alarmDefaults = {
    comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
    treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
  };
  const hourly = {
    ...alarmDefaults,
    metric: props.requests(cdk.Duration.hours(1)),
    threshold: props.requestsPerHour,
  };
  const isOff = `is shut off: ${props.effect}. See docs/operations.md, section 'Request floods', to turn it back on.`;

  const busy = new cloudwatch.Alarm(scope, "BusyAlarm", {
    ...hourly,
    alarmName: `syncro-${name}-api-busy`,
    alarmDescription: `The ${name} API had far more requests than normal in the last hour. If this continues, it is shut off automatically.`,
    evaluationPeriods: 1,
  });
  busy.addAlarmAction(new actions.SnsAction(alerts));

  const flood = new cloudwatch.Alarm(scope, "FloodAlarm", {
    ...hourly,
    alarmName: `syncro-${name}-api-flood`,
    alarmDescription: `The ${name} API is being flooded and ${isOff}`,
    evaluationPeriods: FLOOD_HOURS_BEFORE_SHUTOFF,
  });
  flood.addAlarmAction(new actions.LambdaAction(offSwitch), new actions.SnsAction(alerts));

  const surge = new cloudwatch.Alarm(scope, "SurgeAlarm", {
    ...alarmDefaults,
    metric: props.requests(cdk.Duration.minutes(5)),
    threshold: SURGE_REQUESTS_PER_5_MINUTES,
    alarmName: `syncro-${name}-api-surge`,
    alarmDescription: `The ${name} API got an attack-sized number of requests within five minutes and ${isOff}`,
    evaluationPeriods: 1,
  });
  surge.addAlarmAction(
    // Two alarms run this function, so the second permission needs its own ID.
    new actions.LambdaAction(offSwitch, { useUniquePermissionId: true }),
    new actions.SnsAction(alerts),
  );
}
