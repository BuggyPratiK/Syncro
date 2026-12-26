/**
 * Flood guard for the dashboard API. It shuts the API off by disabling its
 * default endpoint, the only address it has. A zero stage throttle would not be
 * enough here: routes with their own throttle would stay open.
 *
 * A custom domain would keep working while the default endpoint is disabled, so
 * one must not be added without changing the off switch.
 */

import * as cdk from "aws-cdk-lib";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import * as iam from "aws-cdk-lib/aws-iam";
import * as sns from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";
import { addFloodGuard } from "./flood-guard";

/**
 * An hour averaging five requests per second. That is half the tightest route
 * throttle, so a flood held back on a single route is still noticed.
 */
export const DASHBOARD_FLOOD_REQUESTS_PER_HOUR = 18_000;

export class DashboardFloodGuard extends Construct {
  constructor(scope: Construct, id: string, props: { api: apigwv2.HttpApi; alerts: sns.ITopic }) {
    super(scope, id);
    const { api, alerts } = props;

    addFloodGuard(this, {
      name: "dashboard",
      effect: "nobody can use the dashboard, but notifications are still sent",
      requests: (period) => api.metricCount({ statistic: "Sum", period }),
      requestsPerHour: DASHBOARD_FLOOD_REQUESTS_PER_HOUR,
      environment: { API_ID: api.apiId },
      // Limited to the settings of this one API; its routes and stages are separate resources.
      shutOffPermission: new iam.PolicyStatement({
        sid: "ShutOffDashboardApi",
        actions: ["apigateway:PATCH"],
        resources: [
          cdk.Stack.of(this).formatArn({
            service: "apigateway",
            account: "",
            resource: "/apis",
            resourceName: api.apiId,
          }),
        ],
      }),
      alerts,
    });
  }
}
