/**
 * Creates the SSM Parameter Store client used for reading and writing secrets.
 * Every SSM client comes from here, so none is ever created without time limits.
 */

import { SSMClient } from "@aws-sdk/client-ssm";
import { AWS_REQUEST_TIMEOUTS } from "./aws-timeouts";
import { getBaseEnv } from "./env";

export function createSsmClient(): SSMClient {
  return new SSMClient({
    region: getBaseEnv().AWS_REGION,
    maxAttempts: 2,
    requestHandler: { ...AWS_REQUEST_TIMEOUTS },
  });
}
