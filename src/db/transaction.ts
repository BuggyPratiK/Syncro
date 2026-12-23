/**
 * Sends a DynamoDB transaction, retrying conflicts.
 *
 * DynamoDB cancels a transaction when another request is changing one of the
 * same items, and the SDK does not retry that. It is ordinary here: every new
 * destination updates one service-wide counter, so unrelated workspaces can
 * collide.
 */

import { randomUUID } from "crypto";
import { TransactWriteCommand, type DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { ddb } from "./client";
import { backoffMs, isTransient, sleep } from "./dynamo-errors";

export type TxItem = NonNullable<ConstructorParameters<typeof TransactWriteCommand>[0]["TransactItems"]>[number];

const MAX_ATTEMPTS = 3;

/**
 * Applies all `items` or none. Makes up to three attempts when the failure is
 * temporary; anything else, including a failed condition, is thrown at once.
 */
export async function sendTransaction(items: TxItem[], client: DynamoDBDocumentClient = ddb): Promise<void> {
  // One token for all attempts: if an earlier one was applied but its reply was
  // lost, DynamoDB reports success instead of applying the changes twice.
  const command = { TransactItems: items, ClientRequestToken: randomUUID() };
  for (let attempt = 1; ; attempt++) {
    try {
      await client.send(new TransactWriteCommand(command));
      return;
    } catch (error) {
      if (attempt === MAX_ATTEMPTS || !isTransient(error)) throw error;
      await sleep(backoffMs(attempt));
    }
  }
}
