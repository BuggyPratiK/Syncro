import { GetCommand, QueryCommand, type QueryCommandInput } from "@aws-sdk/lib-dynamodb";
import type { OperatorContext } from "./plan";

export type Key = { PK: string; SK: string };

/** Reads one item, or only the named attributes of it. */
export async function get<T>({ doc, table }: OperatorContext, key: Key, attributes?: string[]): Promise<T | undefined> {
  const out = await doc.send(
    new GetCommand({
      TableName: table,
      Key: key,
      ConsistentRead: true,
      ...(attributes ? { ProjectionExpression: attributes.join(", ") } : {}),
    }),
  );
  return out.Item as T | undefined;
}

export async function queryAll<T>({ doc, table }: OperatorContext, input: Omit<QueryCommandInput, "TableName">): Promise<T[]> {
  const items: T[] = [];
  let next: Record<string, unknown> | undefined;
  do {
    const page = await doc.send(new QueryCommand({ ...input, TableName: table, ExclusiveStartKey: next }));
    items.push(...((page.Items ?? []) as T[]));
    next = page.LastEvaluatedKey;
  } while (next);
  return items;
}

export function queryPartition<T>(ctx: OperatorContext, pk: string, skPrefix: string): Promise<T[]> {
  return queryAll(ctx, {
    KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
    ExpressionAttributeValues: { ":pk": pk, ":sk": skPrefix },
    ConsistentRead: true,
  });
}

/** Items listed for a workspace. The index follows the table with a short delay. */
export function queryIndex<T>(ctx: OperatorContext, gsi1pk: string): Promise<T[]> {
  return queryAll(ctx, {
    IndexName: "type-index",
    KeyConditionExpression: "GSI1PK = :gsi",
    ExpressionAttributeValues: { ":gsi": gsi1pk },
  });
}
