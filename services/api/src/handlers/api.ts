import { loadConfig } from "../config";
import { createAwsContext } from "../aws-context";
import { handleApiRequest } from "../http/api-router";
import type { ApiEvent, ApiResult } from "../http/respond";
import type { ServiceContext } from "../services/context";

let context: ServiceContext | undefined;

/** Lambda: routes, reports, bus status, announcements, parent page, notifications and demo controls. */
export async function handler(event: ApiEvent): Promise<ApiResult> {
  context ??= createAwsContext(loadConfig(), "api");
  return handleApiRequest(event, context);
}
