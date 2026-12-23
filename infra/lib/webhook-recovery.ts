/**
 * Scheduled recovery of failed webhooks: a small Lambda that asks GitHub to send
 * them again (src/recovery). It has no public entry point and can read only the
 * GitHub App's private key.
 */

import * as cdk from "aws-cdk-lib";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import * as actions from "aws-cdk-lib/aws-cloudwatch-actions";
import * as events from "aws-cdk-lib/aws-events";
import * as targets from "aws-cdk-lib/aws-events-targets";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as lambdaNodejs from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import type * as sns from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";

export interface WebhookRecoveryProps {
  /** Topic that is told when recovery keeps failing. */
  alerts: sns.ITopic;
  githubAppId: string;
  ssmParamPrefix: string;
  privateKeyParam: string;
  logLevel?: string;
  secretsEpoch?: string;
}

export class WebhookRecovery extends Construct {
  constructor(scope: Construct, id: string, props: WebhookRecoveryProps) {
    super(scope, id);

    const logGroup = new logs.LogGroup(this, "Logs", {
      logGroupName: "/syncro/recovery",
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    const fn = new lambdaNodejs.NodejsFunction(this, "Function", {
      functionName: "syncro-recovery",
      runtime: lambda.Runtime.NODEJS_24_X,
      entry: "src/recovery/handler.ts",
      handler: "handler",
      memorySize: 256,
      // Shorter than the schedule's interval, so that runs never overlap.
      timeout: cdk.Duration.minutes(3),
      // The next scheduled run is the retry.
      retryAttempts: 0,
      logGroup,
      bundling: { minify: true, sourceMap: true, target: "node24", bundleAwsSDK: true },
      environment: {
        LOG_LEVEL: props.logLevel ?? "info",
        GITHUB_APP_ID: props.githubAppId,
        SSM_PARAM_PREFIX: props.ssmParamPrefix,
        GITHUB_APP_PRIVATE_KEY_PARAM: props.privateKeyParam,
        ...(props.secretsEpoch ? { SECRETS_EPOCH: props.secretsEpoch } : {}),
      },
    });
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        sid: "ReadGithubAppPrivateKey",
        actions: ["ssm:GetParameter"],
        resources: [
          cdk.Stack.of(this).formatArn({
            service: "ssm",
            resource: "parameter",
            resourceName: props.privateKeyParam.replace(/^\//, ""),
          }),
        ],
      }),
    );

    new events.Rule(this, "Schedule", {
      description: "Runs Syncro's webhook recovery",
      schedule: events.Schedule.rate(cdk.Duration.minutes(10)),
      targets: [new targets.LambdaFunction(fn)],
    });

    // A single failed run is made up for by the next one; several an hour are not.
    const failing = new cloudwatch.Alarm(this, "FailingAlarm", {
      alarmName: "syncro-recovery-failing",
      alarmDescription:
        "The job that recovers failed webhooks keeps failing, so lost notifications are not sent again. Check the log group /syncro/recovery.",
      metric: fn.metricErrors({ statistic: "Sum", period: cdk.Duration.hours(1) }),
      threshold: 3,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });
    failing.addAlarmAction(new actions.SnsAction(props.alerts));
  }
}
