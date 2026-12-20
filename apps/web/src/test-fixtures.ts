import {
  DEMO_ROUTES,
  DEMO_SCHOOL,
  DEMO_SEGMENTS,
  type BoardResponse,
  type RiskLevel,
  type SegmentRiskRecord,
} from "@raahrakshak/shared";

export const SIX_OH_FIVE = "2026-12-18T00:35:00.000Z";

export function riskRecord(segmentId: string, level: RiskLevel, score: number | null): SegmentRiskRecord {
  return {
    segmentId,
    level,
    score,
    contributions: [],
    notes: [],
    forecastStatus: "OK",
    evaluatedAt: SIX_OH_FIVE,
    algorithmVersion: "v2",
    mode: "REPLAY",
    forecastGrid: null,
  };
}

/** The demo school on the replay clock at 06:05, every stretch MODERATE unless overridden. */
export function boardFixture(overrides: Partial<BoardResponse> = {}): BoardResponse {
  return {
    clock: {
      mode: "REPLAY",
      now: SIX_OH_FIVE,
      running: false,
      replayWindow: { start: "2026-12-17T23:30:00.000Z", end: "2026-12-18T03:00:00.000Z" },
    },
    school: DEMO_SCHOOL,
    segments: DEMO_SEGMENTS,
    routes: DEMO_ROUTES.map((route) => ({
      ...route,
      status: { routeId: route.routeId, status: "ON_TIME", delayMinutes: null, reasonCode: "OTHER", note: null, updatedAt: null, mode: "REPLAY" },
    })),
    risks: DEMO_SEGMENTS.map((segment) => riskRecord(segment.segmentId, "MODERATE", 40)),
    ...overrides,
  };
}
