import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import type { SSMClient } from "@aws-sdk/client-ssm";

export interface OperatorContext {
  doc: DynamoDBDocumentClient;
  table: string;
  ssm: Pick<SSMClient, "send">;
  /** Where the Discord URLs are stored, e.g. `/syncro/prod`. */
  paramPrefix: string;
}

/** What a command found and would do. Building a plan only reads. */
export interface Plan {
  lines: string[];
  /** Absent when there is nothing to change. */
  apply?: () => Promise<void>;
}

/** An expected problem whose message is meant for the operator. */
export class OperatorError extends Error {}
