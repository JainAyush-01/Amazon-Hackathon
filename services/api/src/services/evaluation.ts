import {
  assembleRiskInput,
  calculateSegmentRisk,
  describeContribution,
  formatPoints,
  highRiskText,
  nearestAirport,
  routesUsingSegment,
  type AirportReading,
  type ForecastSnapshot,
  type HighRiskCause,
  type Segment,
  type SegmentEvaluation,
  type SegmentRiskRecord,
} from "@raahrakshak/shared";
import { countMetric, log } from "../log";
import type { SchoolData } from "../store/data-store";
import { loadSchool, type EvaluationOutcome, type EvaluationRequest, type ServiceContext } from "./context";
import { createAnnouncement, createNotification } from "./messages";

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Re-scores segments with rules v2 and saves the result. A segment that newly turns HIGH notifies the
 * in-charge once and queues a spoken alert for every route that uses the stretch.
 */
export async function evaluateSegments(ctx: ServiceContext, request: EvaluationRequest): Promise<EvaluationOutcome> {
  const { mode, now, trigger } = request;
  const data = await loadSchool(ctx);
  const wanted = request.segmentIds ?? data.segments.map((segment) => segment.segmentId);

  const results: SegmentEvaluation[] = [];
  const targets: Segment[] = [];
  for (const segmentId of wanted) {
    const segment = data.segments.find((candidate) => candidate.segmentId === segmentId);
    if (segment) targets.push(segment);
    else results.push({ segmentId, ok: false, error: "Unknown segment" });
  }

  let forecasts = new Map<string, ForecastSnapshot>();
  let forecastError: string | null = null;
  try {
    forecasts = await ctx.forecastProvider(mode).forecasts(targets, now);
  } catch (error) {
    forecastError = `the forecast service did not answer (${errorText(error)})`;
    countMetric("ForecastFetchFailures", "evaluate");
    log("warn", "forecast_fetch_failed", { mode, error: errorText(error) });
  }

  const airportReadings = new Map<string, AirportReading | null>();
  const airports = new Set(targets.flatMap((segment) => nearestAirport(segment.midpoint)?.airport.icao ?? []));
  for (const icao of airports) {
    try {
      airportReadings.set(icao, await ctx.airportProvider(mode).latest(icao, now));
    } catch (error) {
      countMetric("AirportFetchFailures", "evaluate");
      log("warn", "airport_fetch_failed", { mode, icao, error: errorText(error) });
    }
  }

  for (const segment of targets) {
    try {
      const icao = nearestAirport(segment.midpoint)?.airport.icao;
      const snapshot = forecasts.get(segment.segmentId) ?? null;
      const input = assembleRiskInput({
        now,
        segment,
        forecast: snapshot,
        forecastError: snapshot ? null : (forecastError ?? "no forecast for this stretch"),
        airportReading: icao ? (airportReadings.get(icao) ?? null) : null,
        latestReport: await ctx.store.latestReport(mode, segment.segmentId, now),
      });
      const record: SegmentRiskRecord = {
        ...calculateSegmentRisk(input),
        segmentId: segment.segmentId,
        mode,
        forecastGrid: snapshot?.gridLocation ?? null,
      };
      const previous = await ctx.store.risk(mode, ctx.schoolId, segment.segmentId);
      await ctx.store.putRisk(ctx.schoolId, record);
      const becameHigh = record.level === "HIGH" && previous?.level !== "HIGH";
      if (becameHigh) await announceHighRisk(ctx, data, segment, record);
      results.push({ segmentId: segment.segmentId, ok: true, risk: record, becameHigh });
    } catch (error) {
      countMetric("SegmentEvaluationErrors", "evaluate");
      log("error", "segment_evaluation_failed", { segmentId: segment.segmentId, mode, trigger, error: errorText(error) });
      results.push({ segmentId: segment.segmentId, ok: false, error: "Evaluation failed; the last saved risk is unchanged" });
    }
  }

  log("info", "evaluation_finished", {
    mode,
    now,
    trigger,
    segments: targets.length,
    high: results.filter((result) => result.ok && result.risk.level === "HIGH").length,
    failed: results.filter((result) => !result.ok).length,
  });
  return { results };
}

/** The fresh fog report behind a HIGH level, if any, so the driver hears what was seen and when. */
export function highRiskCause(record: SegmentRiskRecord): HighRiskCause | null {
  for (const part of record.contributions) {
    if (part.kind === "REPORT" && part.points > 0 && (part.reportType === "DENSE_FOG" || part.reportType === "POOR_VISIBILITY")) {
      return { reportType: part.reportType, ageMinutes: part.ageMinutes };
    }
  }
  return null;
}

async function announceHighRisk(ctx: ServiceContext, data: SchoolData, segment: Segment, record: SegmentRiskRecord) {
  const routes = routesUsingSegment(segment.segmentId, data.routes);
  const reasons = record.contributions
    .filter((part) => part.points !== 0)
    .map((part) => `${describeContribution(part)} (${formatPoints(part.points)})`);
  const routeNames = routes.map((route) => route.name.en).join(" and ");
  const message = `${segment.name.en} is HIGH (score ${record.score}) on ${routeNames}. ${reasons.join("; ")}.`;

  await createNotification(
    ctx,
    {
      mode: record.mode,
      type: "HIGH_RISK",
      clockTime: record.evaluatedAt,
      routeIds: routes.map((route) => route.routeId),
      segmentId: segment.segmentId,
      title: `High fog risk: ${segment.name.en}`,
      message,
    },
    {
      audience: "dispatcher",
      subject: `RaahRakshak: HIGH fog risk at ${segment.name.en}`,
      lines: [message, "", "Review the routes that use this stretch before the next departure."],
    },
  );

  const cause = highRiskCause(record);
  for (const route of routes) {
    await createAnnouncement(ctx, {
      mode: record.mode,
      routeId: route.routeId,
      kind: "HIGH_RISK",
      clockTime: record.evaluatedAt,
      segmentId: segment.segmentId,
      text: { hi: highRiskText(segment.name, cause, "hi"), en: highRiskText(segment.name, cause, "en") },
    });
  }
}
