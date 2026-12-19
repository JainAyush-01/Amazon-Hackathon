import { timingSafeEqual } from "node:crypto";
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { ZodError, type ZodType } from "zod";
import { log } from "../log";

export type ApiEvent = APIGatewayProxyEventV2;
export type ApiResult = APIGatewayProxyStructuredResultV2;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (message: string) => new HttpError(404, "NOT_FOUND", message);

export function json(status: number, body: unknown): ApiResult {
  return {
    statusCode: status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    body: JSON.stringify(body),
  };
}

export function errorResponse(error: unknown): ApiResult {
  if (error instanceof HttpError) {
    return json(error.status, { error: { code: error.code, message: error.message } });
  }
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    const where = issue && issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
    return json(400, { error: { code: "VALIDATION_ERROR", message: `${where}${issue?.message ?? "invalid request"}` } });
  }
  log("error", "unhandled_error", { error: error instanceof Error ? error.message : String(error) });
  return json(500, { error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } });
}

const MAX_BODY_BYTES = 8 * 1024;

export function parseBody<T>(event: ApiEvent, schema: ZodType<T>): T {
  let text = event.body ?? "";
  if (event.isBase64Encoded) text = Buffer.from(text, "base64").toString("utf8");
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) throw new HttpError(413, "PAYLOAD_TOO_LARGE", "Request body is too large");
  let value: unknown = {};
  if (text.trim()) {
    try {
      value = JSON.parse(text);
    } catch {
      throw new HttpError(400, "INVALID_JSON", "Request body is not valid JSON");
    }
  }
  return schema.parse(value);
}

export function pathParam(event: ApiEvent, name: string): string {
  const value = event.pathParameters?.[name];
  if (!value) throw new HttpError(400, "VALIDATION_ERROR", `${name} is required`);
  return value;
}

export function queryParam(event: ApiEvent, name: string): string | null {
  return event.queryStringParameters?.[name] ?? null;
}

/** Demo controls (mode switch, reset, seed) need the deployment's demo key in the x-demo-key header. */
export function requireDemoKey(event: ApiEvent, expected: string | null): void {
  if (!expected) throw new HttpError(403, "DEMO_CONTROLS_DISABLED", "Demo controls are not configured on this deployment");
  const given = Buffer.from(event.headers?.["x-demo-key"] ?? "");
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    throw new HttpError(403, "FORBIDDEN", "A valid demo key is required");
  }
}
