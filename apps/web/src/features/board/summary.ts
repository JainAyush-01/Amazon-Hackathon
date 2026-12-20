import type { BoardResponse, RiskLevel, SegmentRiskRecord } from "@raahrakshak/shared";

export interface BoardSummary {
  routes: number;
  highSegments: number;
  unknownSegments: number;
  busesNotOnTime: number;
  lastEvaluatedAt: string | null;
}

export function riskFor(board: BoardResponse, segmentId: string): SegmentRiskRecord | undefined {
  return board.risks.find((risk) => risk.segmentId === segmentId);
}

/** A stretch that has never been evaluated counts as UNKNOWN, never as LOW. */
export function levelFor(board: BoardResponse, segmentId: string): RiskLevel {
  return riskFor(board, segmentId)?.level ?? "UNKNOWN";
}

export function summarize(board: BoardResponse): BoardSummary {
  const levels = board.segments.map((segment) => levelFor(board, segment.segmentId));
  const evaluated = board.risks.map((risk) => risk.evaluatedAt).sort();
  return {
    routes: board.routes.length,
    highSegments: levels.filter((level) => level === "HIGH").length,
    unknownSegments: levels.filter((level) => level === "UNKNOWN").length,
    busesNotOnTime: board.routes.filter((route) => route.status.status !== "ON_TIME").length,
    lastEvaluatedAt: evaluated.at(-1) ?? null,
  };
}
