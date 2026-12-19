import { MODES, evaluateSchema, routeIdSchema, segmentIdSchema } from "@raahrakshak/shared";
import { z } from "zod";
import { loadClock, loadSchool, type EvaluationOutcome, type ServiceContext } from "../services/context";
import { evaluateSegments } from "../services/evaluation";
import { errorResponse, json, notFound, parseBody, pathParam, type ApiEvent, type ApiResult } from "./respond";

/** Payload when the API Lambda invokes the evaluation Lambda directly (after a report, briefing or mode change). */
export const evaluationInvokeSchema = z.strictObject({
  mode: z.enum(MODES),
  now: z.iso.datetime(),
  segmentIds: z.array(segmentIdSchema).max(50).optional(),
  trigger: z.string().max(40),
});

export async function handleEvaluateHttp(event: ApiEvent, ctx: ServiceContext): Promise<ApiResult> {
  try {
    const body = parseBody(event, evaluateSchema);
    const { state, view } = await loadClock(ctx);
    let segmentIds = body.segmentIds;
    if (event.routeKey === "POST /routes/{routeId}/evaluate") {
      const routeId = routeIdSchema.parse(pathParam(event, "routeId"));
      const route = (await loadSchool(ctx)).routes.find((candidate) => candidate.routeId === routeId);
      if (!route) throw notFound(`No route ${routeId}`);
      segmentIds = body.segmentIds ?? route.segmentIds;
    }
    const outcome = await evaluateSegments(ctx, {
      mode: state.mode,
      now: view.now,
      trigger: "refresh",
      ...(segmentIds ? { segmentIds } : {}),
    });
    return json(200, { clock: view, results: outcome.results });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function handleEvaluateInvoke(payload: unknown, ctx: ServiceContext): Promise<EvaluationOutcome> {
  const request = evaluationInvokeSchema.parse(payload);
  return evaluateSegments(ctx, {
    mode: request.mode,
    now: request.now,
    trigger: request.trigger,
    ...(request.segmentIds ? { segmentIds: request.segmentIds } : {}),
  });
}
