/**
 * Flood guard for the public webhook API, which anyone can send unsigned
 * requests to. It shuts the API off by setting the stage throttle to zero.
 *
 * It also owns the alert topic. The operator subscribes an e-mail address to it
 * by hand, so no address appears in the code or the template.
 */

import * as cdk from "aws-cdk-lib";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as iam from "aws-cdk-lib/aws-iam";
import * as sns from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";
import { addFloodGuard } from "./flood-guard";

/** An hour averaging one request per second, half the stage throttle. */
export const FLOOD_REQUESTS_PER_HOUR = 3600;

export class WebhookFloodGuard extends Construct {
  /** Operator alerts, also used by other alarms. */
  public readonly alerts: sns.Topic;

  constructor(scope: Construct, id: string, props: { api: apigateway.RestApi }) {
    super(scope, id);
    const { api } = props;
    const stage = api.deploymentStage;

    // Replacing this topic would drop the operator's subscription.
    this.alerts = new sns.Topic(this, "Alerts", {
      topicName: "syncro-alerts",
      displayName: "Syncro alerts",
    });

    addFloodGuard(this, {
      name: "webhook",
      effect: "no notifications are sent",
      requests: (period) => api.metricCount({ statistic: "Sum", period }),
      requestsPerHour: FLOOD_REQUESTS_PER_HOUR,
      environment: { REST_API_ID: api.restApiId, STAGE_NAME: stage.stageName },
      // Limited to changing this one stage.
      shutOffPermission: new iam.PolicyStatement({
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
      alerts: this.alerts,
    });
  }
}
