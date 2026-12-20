import type { ApiEvent } from "../http/respond";
import { handleApiRequest } from "../http/api-router";
import { handleEvaluateHttp } from "../http/evaluate-router";
import type { ApiResult } from "../http/respond";
import { json } from "../http/respond";
import { handleVoiceRequest } from "../http/voice-router";
import { API_ROUTE_KEYS, EVALUATE_ROUTE_KEYS, VOICE_ROUTE_KEYS, matchRoute, type RouteMatch } from "../routes";
import type { ServiceContext } from "../services/context";
import { UnavailableVoiceClips, type VoiceClips } from "../services/voice";

export interface RawRequest {
  method: string;
  url: string;
  headers?: Record<string, string | undefined>;
  body?: string;
}

/** Builds the API Gateway (HTTP API, payload 2.0) event that a request would produce. */
export function toApiEvent(request: RawRequest, match: RouteMatch): ApiEvent {
  const url = new URL(request.url, "http://localhost");
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(request.headers ?? {})) {
    if (value !== undefined) headers[name.toLowerCase()] = value;
  }
  const query = Object.fromEntries(url.searchParams.entries());
  return {
    version: "2.0",
    routeKey: match.routeKey,
    rawPath: url.pathname,
    rawQueryString: url.searchParams.toString(),
    headers,
    queryStringParameters: Object.keys(query).length > 0 ? query : undefined,
    pathParameters: Object.keys(match.pathParameters).length > 0 ? match.pathParameters : undefined,
    body: request.body || undefined,
    isBase64Encoded: false,
    requestContext: { http: { method: request.method, path: url.pathname } },
  } as unknown as ApiEvent;
}

/** Routes a request to the API, evaluation or voice handler exactly as the deployed API Gateway would. */
export async function dispatch(
  request: RawRequest,
  ctx: ServiceContext,
  voice: VoiceClips = new UnavailableVoiceClips(),
): Promise<ApiResult> {
  const path = new URL(request.url, "http://localhost").pathname;
  const apiMatch = matchRoute(request.method, path, API_ROUTE_KEYS);
  if (apiMatch) return handleApiRequest(toApiEvent(request, apiMatch), ctx);
  const evaluateMatch = matchRoute(request.method, path, EVALUATE_ROUTE_KEYS);
  if (evaluateMatch) return handleEvaluateHttp(toApiEvent(request, evaluateMatch), ctx);
  const voiceMatch = matchRoute(request.method, path, VOICE_ROUTE_KEYS);
  if (voiceMatch) return handleVoiceRequest(toApiEvent(request, voiceMatch), ctx, voice);
  return json(404, { error: { code: "NOT_FOUND", message: "No such endpoint" } });
}
