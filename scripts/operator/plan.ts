import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

export interface OperatorContext {
  doc: DynamoDBDocumentClient;
  table: string;
}

/** What a command found and would do. Building a plan only reads. */
export interface Plan {
  lines: string[];
  /** Absent when there is nothing to change. */
  apply?: () => Promise<void>;
}

/** An expected problem whose message is meant for the operator. */
export class OperatorError extends Error {}
