import { randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import { SNSClient } from "@aws-sdk/client-sns";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import type { ApiConfig } from "./config";
import type { EvaluationOutcome, EvaluationRequest, ServiceContext } from "./services/context";
import { evaluateSegments } from "./services/evaluation";
import { DisabledNotifier, SnsNotifier } from "./services/notifier";
import {
  AviationWeatherAirportProvider,
  OpenMeteoForecastProvider,
  ReplayAirportProvider,
  ReplayForecastProvider,
} from "./services/providers";
import { DataStore } from "./store/data-store";
import { DynamoDriver } from "./store/dynamo-driver";

/** Wires the services to DynamoDB, SNS and (for the API function) the risk-evaluation Lambda. */
export function createAwsContext(config: ApiConfig, role: "api" | "evaluate" | "voice"): ServiceContext {
  const documents = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
    marshallOptions: { removeUndefinedValues: true },
  });
  const store = new DataStore(new DynamoDriver(documents, config.tableName));
  const live = { forecast: new OpenMeteoForecastProvider(store), airport: new AviationWeatherAirportProvider(store) };
  const replay = { forecast: new ReplayForecastProvider(), airport: new ReplayAirportProvider() };

  const ctx: ServiceContext = {
    store,
    schoolId: config.schoolId,
    demoKey: config.demoKey,
    notifier: config.topicArn
      ? new SnsNotifier(new SNSClient({}), config.topicArn, store, config.emailDailyCap)
      : new DisabledNotifier(),
    forecastProvider: (mode) => (mode === "LIVE" ? live.forecast : replay.forecast),
    airportProvider: (mode) => (mode === "LIVE" ? live.airport : replay.airport),
    evaluate: (request) => evaluateSegments(ctx, request),
    realNow: () => new Date().toISOString(),
    newId: () => randomUUID(),
  };

  if (role === "api" && config.evaluateFunctionName) {
    const lambda = new LambdaClient({});
    const functionName = config.evaluateFunctionName;
    ctx.evaluate = (request) => invokeEvaluation(lambda, functionName, request);
  }
  return ctx;
}

async function invokeEvaluation(lambda: LambdaClient, functionName: string, request: EvaluationRequest): Promise<EvaluationOutcome> {
  const out = await lambda.send(
    new InvokeCommand({ FunctionName: functionName, Payload: new TextEncoder().encode(JSON.stringify(request)) }),
  );
  const text = out.Payload ? new TextDecoder().decode(out.Payload) : "";
  if (out.FunctionError) throw new Error(`Risk evaluation failed: ${text.slice(0, 300)}`);
  return JSON.parse(text) as EvaluationOutcome;
}
