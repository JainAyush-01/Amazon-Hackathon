import {
  BatchWriteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
  type DynamoDBDocumentClient,
} from "@aws-sdk/lib-dynamodb";
import type { Item, ItemKey, QueryOptions, TableDriver } from "./driver";

const BATCH_SIZE = 25;
const MAX_BATCH_RETRIES = 6;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class DynamoDriver implements TableDriver {
  constructor(
    private readonly client: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  async get(pk: string, sk: string): Promise<Item | null> {
    const out = await this.client.send(new GetCommand({ TableName: this.tableName, Key: { PK: pk, SK: sk } }));
    return (out.Item as Item | undefined) ?? null;
  }

  async put(item: Item): Promise<void> {
    await this.client.send(new PutCommand({ TableName: this.tableName, Item: item }));
  }

  async query(pk: string, options: QueryOptions = {}): Promise<Item[]> {
    // DynamoDB rejects aliases the expression does not use, so #sk is only sent with a sort-key condition.
    const names: Record<string, string> = { "#pk": "PK" };
    const values: Record<string, unknown> = { ":pk": pk };
    let condition = "#pk = :pk";
    if (options.beginsWith !== undefined) {
      condition += " AND begins_with(#sk, :prefix)";
      values[":prefix"] = options.beginsWith;
    } else if (options.between) {
      condition += " AND #sk BETWEEN :from AND :to";
      values[":from"] = options.between[0];
      values[":to"] = options.between[1];
    } else if (options.after !== undefined) {
      condition += " AND #sk > :after";
      values[":after"] = options.after;
    }
    if (condition.includes("#sk")) names["#sk"] = "SK";

    const items: Item[] = [];
    let startKey: Record<string, unknown> | undefined;
    do {
      const out = await this.client.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: condition,
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: values,
          ScanIndexForward: !options.descending,
          ...(options.limit !== undefined ? { Limit: options.limit - items.length } : {}),
          ...(startKey ? { ExclusiveStartKey: startKey } : {}),
        }),
      );
      items.push(...((out.Items ?? []) as Item[]));
      startKey = out.LastEvaluatedKey;
    } while (startKey && (options.limit === undefined || items.length < options.limit));
    return items;
  }

  async deleteMany(keys: ItemKey[]): Promise<void> {
    for (let start = 0; start < keys.length; start += BATCH_SIZE) {
      let requests = keys
        .slice(start, start + BATCH_SIZE)
        .map((key) => ({ DeleteRequest: { Key: { PK: key.PK, SK: key.SK } } }));
      for (let attempt = 0; requests.length > 0; attempt++) {
        if (attempt > MAX_BATCH_RETRIES) throw new Error("DynamoDB kept throttling a batch delete");
        if (attempt > 0) await sleep(200 * 2 ** attempt);
        const out = await this.client.send(new BatchWriteCommand({ RequestItems: { [this.tableName]: requests } }));
        requests = (out.UnprocessedItems?.[this.tableName] ?? []) as typeof requests;
      }
    }
  }

  async increment(pk: string, sk: string, by: number, cap: number, expiresAt?: number): Promise<number | null> {
    if (by > cap) return null;
    try {
      const out = await this.client.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { PK: pk, SK: sk },
          UpdateExpression: expiresAt ? "SET #expiresAt = if_not_exists(#expiresAt, :expiresAt) ADD #count :by" : "ADD #count :by",
          ConditionExpression: "attribute_not_exists(#count) OR #count <= :max",
          ExpressionAttributeNames: { "#count": "count", ...(expiresAt ? { "#expiresAt": "expiresAt" } : {}) },
          ExpressionAttributeValues: { ":by": by, ":max": cap - by, ...(expiresAt ? { ":expiresAt": expiresAt } : {}) },
          ReturnValues: "UPDATED_NEW",
        }),
      );
      return Number(out.Attributes?.count);
    } catch (error) {
      if (error instanceof Error && error.name === "ConditionalCheckFailedException") return null;
      throw error;
    }
  }
}
