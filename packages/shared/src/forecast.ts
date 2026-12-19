import type { ForecastPoint } from "./types";

export const FORECAST_PICK_TOLERANCE_MIN = 90;

export function isValidVisibility(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export type UsableForecastPoint = ForecastPoint & { visibilityMeters: number };

/**
 * The hourly point nearest `nowIso` that has a valid visibility, within the tolerance.
 * On a tie (now exactly between two hours) the later hour wins, since the bus is about to drive into it.
 */
export function pickForecastPoint(
  points: readonly ForecastPoint[],
  nowIso: string,
  toleranceMinutes: number = FORECAST_PICK_TOLERANCE_MIN,
): UsableForecastPoint | null {
  const now = Date.parse(nowIso);
  let best: UsableForecastPoint | null = null;
  let bestDiff = Number.POSITIVE_INFINITY;
  let bestTime = Number.NEGATIVE_INFINITY;
  for (const point of points) {
    if (!isValidVisibility(point.visibilityMeters)) continue;
    const time = Date.parse(point.validTime);
    if (!Number.isFinite(time)) continue;
    const diff = Math.abs(time - now);
    if (diff > toleranceMinutes * 60_000) continue;
    if (diff < bestDiff || (diff === bestDiff && time > bestTime)) {
      best = { ...point, visibilityMeters: point.visibilityMeters };
      bestDiff = diff;
      bestTime = time;
    }
  }
  return best;
}
