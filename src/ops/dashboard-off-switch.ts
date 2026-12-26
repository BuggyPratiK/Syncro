/**
 * Automatic off switch for the dashboard API.
 *
 * A CloudWatch alarm runs this function during a request flood. It disables the
 * API's default endpoint, so API Gateway answers every request with 404 and no
 * longer runs the dashboard function. Nothing is deleted, notifications keep
 * being sent, and an operator turns the API back on (see docs/operations.md).
 *
 * The result is checked: if API Gateway did not store the change, the function
 * fails, is retried by Lambda, and the operator is notified.
 */

import { ApiGatewayV2Client, UpdateApiCommand } from "@aws-sdk/client-apigatewayv2";
import { logger } from "../utils/logger";
import { isActiveAlarm, type AlarmEvent } from "./alarm-event";

let client: ApiGatewayV2Client | undefined;

function apiGateway(): ApiGatewayV2Client {
  client ??= new ApiGatewayV2Client({
    // API updates have a low account-wide rate limit, hence more attempts.
    maxAttempts: 5,
    requestHandler: { connectionTimeout: 1000, requestTimeout: 5000, throwOnRequestTimeout: true },
  });
  return client;
}

export async function handler(event: AlarmEvent): Promise<void> {
  if (!isActiveAlarm(event)) return;

  const apiId = process.env.API_ID;
  if (!apiId) throw new Error("API_ID is required");

  // The stage deploys automatically, so the change takes effect without a deployment.
  const api = await apiGateway().send(new UpdateApiCommand({ ApiId: apiId, DisableExecuteApiEndpoint: true }));
  if (api.DisableExecuteApiEndpoint !== true) {
    throw new Error("The dashboard API endpoint was not disabled");
  }
  logger.error("Dashboard API shut off after a request flood", { alarmName: event.alarmData?.alarmName });
}
