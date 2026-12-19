import {
  busNumberSchema,
  createReportSchema,
  routeIdSchema,
  setModeSchema,
  simulateReportSchema,
  updateStatusSchema,
} from "@raahrakshak/shared";
import type { ApiRouteKey } from "../routes";
import type { ServiceContext } from "../services/context";
import {
  changeMode,
  getBoard,
  getMode,
  getParentStatus,
  getRouteDetail,
  listAnnouncements,
  listNotifications,
  listRoutes,
  resetReplay,
  seedDemo,
  setStatus,
  startBriefing,
  submitReport,
} from "../services/operations";
import {
  HttpError,
  errorResponse,
  json,
  parseBody,
  pathParam,
  queryParam,
  requireDemoKey,
  type ApiEvent,
  type ApiResult,
} from "./respond";

const CURSOR_PATTERN = /^[0-9TZ:.-]{20,30}#[0-9a-f-]{36}$/;

function limitParam(event: ApiEvent, fallback: number, max: number): number {
  const raw = queryParam(event, "limit");
  if (raw === null) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) throw new HttpError(400, "VALIDATION_ERROR", "limit must be a positive whole number");
  return Math.min(value, max);
}

function cursorParam(event: ApiEvent): string | null {
  const cursor = queryParam(event, "after");
  if (cursor !== null && !CURSOR_PATTERN.test(cursor)) throw new HttpError(400, "VALIDATION_ERROR", "after is not a valid cursor");
  return cursor;
}

const routeIdParam = (event: ApiEvent) => routeIdSchema.parse(pathParam(event, "routeId"));

export async function handleApiRequest(event: ApiEvent, ctx: ServiceContext): Promise<ApiResult> {
  try {
    switch (event.routeKey as ApiRouteKey) {
      case "GET /health":
        return json(200, { ok: true, service: "raahrakshak-api", time: ctx.realNow() });
      case "GET /board":
        return json(200, await getBoard(ctx));
      case "GET /routes":
        return json(200, await listRoutes(ctx));
      case "GET /routes/{routeId}":
        return json(200, await getRouteDetail(ctx, routeIdParam(event)));
      case "POST /routes/{routeId}/reports":
        return json(201, await submitReport(ctx, routeIdParam(event), parseBody(event, createReportSchema), { simulated: false }));
      case "POST /routes/{routeId}/status":
        return json(200, await setStatus(ctx, routeIdParam(event), parseBody(event, updateStatusSchema)));
      case "POST /routes/{routeId}/briefing":
        return json(201, await startBriefing(ctx, routeIdParam(event)));
      case "GET /routes/{routeId}/announcements":
        return json(200, await listAnnouncements(ctx, routeIdParam(event), cursorParam(event), limitParam(event, 10, 20)));
      case "GET /parent/{busNumber}":
        return json(200, await getParentStatus(ctx, busNumberSchema.parse(pathParam(event, "busNumber"))));
      case "GET /notifications":
        return json(200, await listNotifications(ctx, limitParam(event, 20, 50)));
      case "GET /mode":
        return json(200, await getMode(ctx));
      case "POST /mode":
        requireDemoKey(event, ctx.demoKey);
        return json(200, await changeMode(ctx, parseBody(event, setModeSchema)));
      case "POST /demo/seed":
        requireDemoKey(event, ctx.demoKey);
        return json(200, await seedDemo(ctx));
      case "POST /demo/reset":
        requireDemoKey(event, ctx.demoKey);
        return json(200, await resetReplay(ctx));
      case "POST /demo/simulate-report": {
        const body = parseBody(event, simulateReportSchema);
        const request = { segmentId: body.segmentId, reportType: body.reportType, reporterRole: "ATTENDANT" as const };
        return json(201, await submitReport(ctx, body.routeId, request, { simulated: true }));
      }
      default:
        return json(404, { error: { code: "NOT_FOUND", message: "No such endpoint" } });
    }
  } catch (error) {
    return errorResponse(error);
  }
}
