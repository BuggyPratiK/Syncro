/**
 * One-off clean-up of commit and notification records from before they had an
 * expiry: gives them one and removes the author email addresses that commits
 * used to contain.
 *
 * They expire 30 days from now, whatever their age. Their own dates are no safe
 * basis: a commit's date is chosen by its author, and DynamoDB never deletes an
 * item whose expiry lies more than five years in the past.
 *
 * Run it once the version that sets the expiry itself is deployed; records
 * written by an older version afterwards would be missed. Running it again is
 * harmless and changes only what is left.
 */

import { ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { HISTORY_RETENTION_DAYS } from "../../src/contracts/constants";
import { isConditionalCheckFailed } from "../../src/db/dynamo-errors";
import { ttlInDays } from "../../src/utils/format";
import type { OperatorContext, Plan } from "./plan";
import type { Key } from "./read";

/** Records changed at the same time. */
const GROUP_SIZE = 25;

/** Reads the whole table, which is acceptable for a one-off: no index lists these records. */
async function findOldRecords({ doc, table }: OperatorContext): Promise<Key[]> {
  const keys: Key[] = [];
  let next: Record<string, unknown> | undefined;
  do {
    const page = await doc.send(
      new ScanCommand({
        TableName: table,
        // Keys only: other old records in this table can hold webhook URLs.
        ProjectionExpression: "PK, SK",
        FilterExpression:
          "begins_with(PK, :repo) AND (begins_with(SK, :commit) OR begins_with(SK, :notification)) " +
          "AND (attribute_not_exists(#ttl) OR attribute_exists(author_email))",
        ExpressionAttributeNames: { "#ttl": "ttl" },
        ExpressionAttributeValues: { ":repo": "REPO#", ":commit": "COMMIT#", ":notification": "NOTIF#" },
        ConsistentRead: true,
        ExclusiveStartKey: next,
      }),
    );
    keys.push(...((page.Items ?? []) as Key[]));
    next = page.LastEvaluatedKey;
  } while (next);
  return keys;
}

async function cleanRecord({ doc, table }: OperatorContext, { PK, SK }: Key): Promise<void> {
  try {
    await doc.send(
      new UpdateCommand({
        TableName: table,
        Key: { PK, SK },
        UpdateExpression: "SET #ttl = if_not_exists(#ttl, :ttl) REMOVE author_email",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeNames: { "#ttl": "ttl" },
        ExpressionAttributeValues: { ":ttl": ttlInDays(HISTORY_RETENTION_DAYS) },
      }),
    );
  } catch (error) {
    // Deleted since it was listed: nothing left to clean.
    if (!isConditionalCheckFailed(error)) throw error;
  }
}

export async function planHistoryExpiry(ctx: OperatorContext): Promise<Plan> {
  const records = await findOldRecords(ctx);
  if (records.length === 0) return { lines: ["No old commit or notification records left: nothing to do."] };

  const commits = records.filter((key) => key.SK.startsWith("COMMIT#")).length;
  return {
    lines: [
      `${commits} commit and ${records.length - commits} notification records without an expiry, or with an author email`,
      `They are deleted ${HISTORY_RETENTION_DAYS} days from now, and the stored author emails right away. This cannot be undone.`,
    ],
    apply: async () => {
      for (let i = 0; i < records.length; i += GROUP_SIZE) {
        await Promise.all(records.slice(i, i + GROUP_SIZE).map((key) => cleanRecord(ctx, key)));
      }
    },
  };
}
