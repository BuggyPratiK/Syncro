/**
 * Scheduled jobs (src/recovery), each a small Lambda without a public entry point:
 * - `syncro-recovery` asks GitHub to send failed webhooks again. It can read
 *   only the GitHub App's private key.
 * - `syncro-admin-check` pauses organizations whose owner in Syncro no longer
 *   administers them. It can also read and update single table items.
 */

import * as cdk from "aws-cdk-lib";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import * as actions from "aws-cdk-lib/aws-cloudwatch-actions";
import type * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as events from "aws-cdk-lib/aws-events";
import * as targets from "aws-cdk-lib/aws-events-targets";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as lambdaNodejs from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import type * as sns from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";

export interface WebhookRecoveryProps {
  /** Topic that is told when a job keeps failing. */
  alerts: sns.ITopic;
  table: dynamodb.ITable;
  githubAppId: string;
  ssmParamPrefix: string;
  privateKeyParam: string;
  logLevel?: string;
  secretsEpoch?: string;
}

interface Job {
  name: string;
  entry: string;
  timeout: cdk.Duration;
  /** Retries of a failed run. */
  retryAttempts: number;
  schedule: events.Schedule;
  logGroupName: string;
  alarmDescription: string;
  environment?: Record<string, string>;
}

export class WebhookRecovery extends Construct {
  constructor(scope: Construct, id: string, props: WebhookRecoveryProps) {
    super(scope, id);

    this.addJob(this, props, {
      name: "syncro-recovery",
      entry: "src/recovery/handler.ts",
      // Shorter than the schedule's interval, so that runs never overlap.
      timeout: cdk.Duration.minutes(3),
      // The next scheduled run is the retry.
      retryAttempts: 0,
      schedule: events.Schedule.rate(cdk.Duration.minutes(10)),
      logGroupName: "/syncro/recovery",
      alarmDescription:
        "The job that recovers failed webhooks keeps failing, so lost notifications are not sent again. Check the log group /syncro/recovery.",
    });

    const adminCheck = this.addJob(new Construct(this, "AdminCheck"), props, {
      name: "syncro-admin-check",
      entry: "src/recovery/check-admins.handler.ts",
      timeout: cdk.Duration.minutes(10),
      retryAttempts: 2,
      schedule: events.Schedule.cron({ hour: "3", minute: "15" }),
      logGroupName: "/syncro/admin-check",
      alarmDescription:
        "The daily check of organization administrators failed, so people who lost access may still receive notifications. Check the log group /syncro/admin-check.",
      environment: { DYNAMODB_TABLE_NAME: props.table.tableName },
    });
    props.table.grant(adminCheck, "dynamodb:GetItem", "dynamodb:UpdateItem");
  }

  private addJob(scope: Construct, props: WebhookRecoveryProps, job: Job): lambda.Function {
    const logGroup = new logs.LogGroup(scope, "Logs", {
      logGroupName: job.logGroupName,
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    const fn = new lambdaNodejs.NodejsFunction(scope, "Function", {
      functionName: job.name,
      runtime: lambda.Runtime.NODEJS_24_X,
      entry: job.entry,
      handler: "handler",
      memorySize: 256,
      timeout: job.timeout,
      retryAttempts: job.retryAttempts,
      logGroup,
      bundling: { minify: true, sourceMap: true, target: "node24", bundleAwsSDK: true },
      environment: {
        LOG_LEVEL: props.logLevel ?? "info",
        GITHUB_APP_ID: props.githubAppId,
        SSM_PARAM_PREFIX: props.ssmParamPrefix,
        GITHUB_APP_PRIVATE_KEY_PARAM: props.privateKeyParam,
        ...(props.secretsEpoch ? { SECRETS_EPOCH: props.secretsEpoch } : {}),
        ...job.environment,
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

    new events.Rule(scope, "Schedule", {
      description: `Runs ${job.name}`,
      schedule: job.schedule,
      targets: [new targets.LambdaFunction(fn)],
    });

    // One failure is made up for by the next run or retry; three in an hour are not.
    const failing = new cloudwatch.Alarm(scope, "FailingAlarm", {
      alarmName: `${job.name}-failing`,
      alarmDescription: job.alarmDescription,
      metric: fn.metricErrors({ statistic: "Sum", period: cdk.Duration.hours(1) }),
      threshold: 3,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });
    failing.addAlarmAction(new actions.SnsAction(props.alerts));
    return fn;
  }
}
