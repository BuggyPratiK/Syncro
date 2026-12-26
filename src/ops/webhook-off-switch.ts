/**
 * Automatic off switch for the public webhook API.
 *
 * A CloudWatch alarm runs this function when requests stay far above normal
 * for hours. It sets the stage's throttle to zero, so API Gateway refuses every
 * request itself and a flood stops running up costs. Nothing is deleted, and an
 * operator turns the API back on by restoring the limits (see docs/operations.md).
 *
 * The result is checked: if API Gateway did not store the zero limits, the
 * function fails, is retried by Lambda, and the operator is notified.
 */

import { APIGatewayClient, UpdateStageCommand } from "@aws-sdk/client-api-gateway";
import { logger } from "../utils/logger";

/** The part of CloudWatch's alarm event that is used here. */
export interface AlarmEvent {
  alarmData?: { alarmName?: string; state?: { value?: string } };
}

/** Method settings key that covers every route of the stage. */
const ALL_ROUTES = "*/*";

let client: APIGatewayClient | undefined;

function apiGateway(): APIGatewayClient {
  client ??= new APIGatewayClient({
    // Stage updates have a low account-wide rate limit, hence more attempts.
    maxAttempts: 5,
    requestHandler: { connectionTimeout: 1000, requestTimeout: 5000, throwOnRequestTimeout: true },
  });
  return client;
}

export async function handler(event: AlarmEvent): Promise<void> {
  const alarmName = event.alarmData?.alarmName;
  if (event.alarmData?.state?.value !== "ALARM") {
    logger.warn("Off switch called without an active alarm; nothing changed", { alarmName });
    return;
  }

  const restApiId = process.env.REST_API_ID;
  const stageName = process.env.STAGE_NAME;
  if (!restApiId || !stageName) throw new Error("REST_API_ID and STAGE_NAME are required");

  const stage = await apiGateway().send(
    new UpdateStageCommand({
      restApiId,
      stageName,
      patchOperations: [
        { op: "replace", path: `/${ALL_ROUTES}/throttling/rateLimit`, value: "0" },
        { op: "replace", path: `/${ALL_ROUTES}/throttling/burstLimit`, value: "0" },
      ],
    }),
  );

  const settings = stage.methodSettings?.[ALL_ROUTES];
  if (settings?.throttlingRateLimit !== 0 || settings.throttlingBurstLimit !== 0) {
    throw new Error("The webhook API limits were not set to zero");
  }
  logger.error("Webhook API shut off after a request flood", { alarmName, stageName });
}
