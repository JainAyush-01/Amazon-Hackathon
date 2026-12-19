import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, describe, expect, it } from "vitest";
import { DataStore } from "../src/store/data-store";
import { DynamoDriver } from "../src/store/dynamo-driver";

const documents = DynamoDBDocumentClient.from(new DynamoDBClient({ region: "ap-south-1" }));
const dynamo = mockClient(documents);
const driver = new DynamoDriver(documents, "raahrakshak-data");

afterEach(() => dynamo.reset());

describe("DynamoDB access", () => {
  it("finds the latest report on a stretch with one Query, never a Scan", async () => {
    dynamo.on(QueryCommand).resolves({ Items: [] });
    await new DataStore(driver).latestReport("REPLAY", "seg-canal-bridge", "2026-12-18T00:35:00.000Z");
    expect(dynamo.commandCalls(QueryCommand)[0]!.args[0].input).toMatchObject({
      TableName: "raahrakshak-data",
      KeyConditionExpression: "#pk = :pk AND #sk BETWEEN :from AND :to",
      ExpressionAttributeValues: {
        ":pk": "REPLAY#SEGMENT#seg-canal-bridge",
        ":from": "REPORT#",
        ":to": "REPORT#2026-12-18T00:35:00.000Z#~",
      },
      ScanIndexForward: false,
      Limit: 1,
    });
  });

  it("follows pages until the partition is read, naming only the key it filters on", async () => {
    dynamo
      .on(QueryCommand)
      .resolvesOnce({ Items: [{ PK: "p", SK: "a" }], LastEvaluatedKey: { PK: "p", SK: "a" } })
      .resolvesOnce({ Items: [{ PK: "p", SK: "b" }] });
    expect((await driver.query("p")).map((item) => item.SK)).toEqual(["a", "b"]);
    const [first, second] = dynamo.commandCalls(QueryCommand).map((call) => call.args[0].input);
    expect(first).toMatchObject({ KeyConditionExpression: "#pk = :pk", ExpressionAttributeNames: { "#pk": "PK" } });
    expect(first!.ExpressionAttributeNames).not.toHaveProperty("#sk");
    expect(second!.ExclusiveStartKey).toEqual({ PK: "p", SK: "a" });
  });

  it("reports a capped counter as null instead of failing", async () => {
    dynamo.on(UpdateCommand).rejects(Object.assign(new Error("The conditional request failed"), { name: "ConditionalCheckFailedException" }));
    expect(await driver.increment("USAGE", "EMAIL#2026-12-19", 1, 25)).toBeNull();
  });
});
