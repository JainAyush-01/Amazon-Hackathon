/** Every route the API Lambda serves. infra/template.yaml must declare exactly these (a test checks it). */
export const API_ROUTE_KEYS = [
  "GET /health",
  "GET /board",
  "GET /routes",
  "GET /routes/{routeId}",
  "POST /routes/{routeId}/reports",
  "POST /routes/{routeId}/status",
  "POST /routes/{routeId}/briefing",
  "GET /routes/{routeId}/announcements",
  "GET /parent/{busNumber}",
  "GET /notifications",
  "GET /mode",
  "POST /mode",
  "POST /demo/seed",
  "POST /demo/reset",
  "POST /demo/simulate-report",
] as const;

/** Routes served by the risk-evaluation Lambda. */
export const EVALUATE_ROUTE_KEYS = ["POST /evaluate", "POST /routes/{routeId}/evaluate"] as const;

/** Routes served by the voice Lambda (Amazon Polly and the S3 clip cache). */
export const VOICE_ROUTE_KEYS = [
  "GET /routes/{routeId}/announcements/{announcementId}/audio",
  "GET /parent/{busNumber}/audio",
] as const;

export type ApiRouteKey = (typeof API_ROUTE_KEYS)[number];
export type EvaluateRouteKey = (typeof EVALUATE_ROUTE_KEYS)[number];
export type VoiceRouteKey = (typeof VOICE_ROUTE_KEYS)[number];

export interface RouteMatch {
  routeKey: string;
  pathParameters: Record<string, string>;
}

/** Resolves a raw request the way API Gateway does, for the local server. */
export function matchRoute(method: string, path: string, routeKeys: readonly string[]): RouteMatch | null {
  const parts = path.split("/").filter(Boolean);
  for (const routeKey of routeKeys) {
    const [keyMethod, keyPath = ""] = routeKey.split(" ");
    if (keyMethod !== method.toUpperCase()) continue;
    const pattern = keyPath.split("/").filter(Boolean);
    if (pattern.length !== parts.length) continue;
    const pathParameters: Record<string, string> = {};
    const matches = pattern.every((piece, i) => {
      const param = /^\{(\w+)\}$/.exec(piece);
      if (param?.[1]) {
        pathParameters[param[1]] = decodeURIComponent(parts[i] ?? "");
        return true;
      }
      return piece === parts[i];
    });
    if (matches) return { routeKey, pathParameters };
  }
  return null;
}
