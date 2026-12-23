/**
 * Strongly consistent batch reads.
 */

import { BatchGetCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "./client";
import { tableName } from "./table";

type Key = { PK: string; SK: string };

/** DynamoDB kept returning some keys unread, so what they hold is unknown. */
export class BatchReadIncompleteError extends Error {
  constructor() {
    super("Some items could not be read");
    this.name = "BatchReadIncompleteError";
  }
}

/**
 * Reads up to 100 items and retries unprocessed keys once. Throws if any key is
 * still unread, so a caller never mistakes an unread item for a missing one.
 */
export async function consistentBatchGet(keys: Key[]): Promise<Array<Record<string, unknown>>> {
  const table = tableName();
  let pending = keys;
  const found: Array<Record<string, unknown>> = [];

  for (let attempt = 0; attempt < 2 && pending.length > 0; attempt++) {
    const out = await ddb.send(
      new BatchGetCommand({ RequestItems: { [table]: { Keys: pending, ConsistentRead: true } } }),
    );
    found.push(...((out.Responses?.[table] ?? []) as Array<Record<string, unknown>>));
    pending = (out.UnprocessedKeys?.[table]?.Keys ?? []) as Key[];
  }

  if (pending.length > 0) throw new BatchReadIncompleteError();
  return found;
}
