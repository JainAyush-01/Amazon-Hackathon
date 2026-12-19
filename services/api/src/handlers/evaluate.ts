import { loadConfig } from "../config";
import { createAwsContext } from "../aws-context";
import { handleEvaluateHttp, handleEvaluateInvoke } from "../http/evaluate-router";
import type { ApiEvent, ApiResult } from "../http/respond";
import type { EvaluationOutcome, ServiceContext } from "../services/context";

let context: ServiceContext | undefined;

const isHttpEvent = (event: unknown): event is ApiEvent =>
  typeof event === "object" && event !== null && "routeKey" in event && "requestContext" in event;

/** Lambda: risk evaluation. Called over HTTP (Refresh) and directly by the API function. */
export async function handler(event: unknown): Promise<ApiResult | EvaluationOutcome> {
  context ??= createAwsContext(loadConfig(), "evaluate");
  return isHttpEvent(event) ? handleEvaluateHttp(event, context) : handleEvaluateInvoke(event, context);
}
