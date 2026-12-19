import { AIRPORT_MAX_DISTANCE_KM } from "./airports";
import { isValidVisibility } from "./forecast";
import { ageMinutes, isIsoTime } from "./time";
import type { ReporterRole, ReportType, RiskLevel } from "./types";

export const ALGORITHM_VERSION = "v2" as const;

/** The forecast counts only if it was fetched within this many minutes. */
export const FORECAST_MAX_FETCH_AGE_MIN = 60;
/** An airport reading counts only while it is younger than this. */
export const AIRPORT_MAX_AGE_MIN = 60;
/** Reports older than this score nothing. */
export const REPORT_MAX_AGE_MIN = 120;
/** Timestamps up to this far ahead of `now` are treated as clock drift rather than the future. */
export const CLOCK_TOLERANCE_MIN = 2;

export const HIGH_THRESHOLD = 60;
export const MODERATE_THRESHOLD = 30;

export interface ForecastEvidence {
  visibilityMeters: number;
  validTime: string;
  fetchedAt: string;
  modelRunTime: string | null;
  /** Shown for context only; humidity never adds points. */
  relativeHumidity: number | null;
}

export interface AirportEvidence {
  icao: string;
  name: string;
  distanceKm: number;
  visibilityMeters: number;
  observedAt: string;
}

export interface ReportEvidence {
  reportId: string;
  reportType: ReportType;
  reportedAt: string;
  reporterRole: ReporterRole;
  routeId: string | null;
  isSimulated: boolean;
}

export interface RiskInput {
  now: string;
  forecast: ForecastEvidence | null;
  /** Why the forecast is missing, for the note shown to the in-charge. */
  forecastError?: string | null;
  airport: AirportEvidence | null;
  /** The latest report for the segment. */
  report: ReportEvidence | null;
}

export type RiskContribution =
  | ({ kind: "FORECAST"; points: number; ageMinutes: number } & ForecastEvidence)
  | ({ kind: "AIRPORT"; points: number; ageMinutes: number } & AirportEvidence)
  | ({ kind: "REPORT"; points: number; ageMinutes: number } & ReportEvidence);

export type RiskNoteCode =
  | "FORECAST_UNAVAILABLE"
  | "FORECAST_STALE"
  | "FORECAST_INVALID"
  | "AIRPORT_TOO_FAR"
  | "AIRPORT_INVALID"
  | "AIRPORT_STALE"
  | "AIRPORT_IN_FUTURE"
  | "REPORT_STALE"
  | "REPORT_IN_FUTURE"
  | "NO_FRESH_EVIDENCE";

export interface RiskNote {
  code: RiskNoteCode;
  message: string;
}

export type ForecastStatus = "OK" | "STALE" | "UNAVAILABLE";

export interface RiskResult {
  level: RiskLevel;
  /** 0-100, or null when the level is UNKNOWN. */
  score: number | null;
  /** Every input that was used, including ones worth 0 points. */
  contributions: RiskContribution[];
  /** Inputs that were missing or ignored, and why. */
  notes: RiskNote[];
  forecastStatus: ForecastStatus;
  evaluatedAt: string;
  algorithmVersion: typeof ALGORITHM_VERSION;
}

export function forecastPoints(visibilityMeters: number): number {
  if (visibilityMeters < 1000) return 70;
  if (visibilityMeters < 3000) return 40;
  if (visibilityMeters < 5000) return 15;
  return 0;
}

export function airportPoints(visibilityMeters: number): number {
  if (visibilityMeters < 200) return 40;
  if (visibilityMeters < 500) return 25;
  if (visibilityMeters < 1000) return 10;
  return 0;
}

/** Points for 0-15, 16-60 and 61-120 minutes old. */
const REPORT_POINTS: Record<ReportType, readonly [number, number, number]> = {
  DENSE_FOG: [60, 45, 25],
  POOR_VISIBILITY: [40, 30, 15],
  LIGHT_FOG: [15, 10, 5],
  CLEAR: [-20, -10, 0],
};

export function reportPoints(reportType: ReportType, ageMinutes: number): number {
  const [fresh, recent, old] = REPORT_POINTS[reportType];
  if (ageMinutes <= 15) return fresh;
  if (ageMinutes <= 60) return recent;
  if (ageMinutes <= REPORT_MAX_AGE_MIN) return old;
  return 0;
}

export function levelForScore(score: number): Exclude<RiskLevel, "UNKNOWN"> {
  if (score >= HIGH_THRESHOLD) return "HIGH";
  if (score >= MODERATE_THRESHOLD) return "MODERATE";
  return "LOW";
}

export function calculateSegmentRisk(input: RiskInput): RiskResult {
  const { now } = input;
  if (!isIsoTime(now)) throw new RangeError("now must be an ISO 8601 timestamp");

  const contributions: RiskContribution[] = [];
  const notes: RiskNote[] = [];
  const forecastStatus = addForecast(input, contributions, notes);
  addAirport(input, contributions, notes);
  addReport(input, contributions, notes);

  const base = { contributions, notes, forecastStatus, evaluatedAt: now, algorithmVersion: ALGORITHM_VERSION };
  if (contributions.length === 0) {
    notes.push({
      code: "NO_FRESH_EVIDENCE",
      message: "No fresh forecast, airport reading or report, so the risk cannot be calculated",
    });
    return { ...base, level: "UNKNOWN", score: null };
  }

  const raw = contributions.reduce((sum, part) => sum + part.points, 0);
  const score = Math.min(100, Math.max(0, raw));
  return { ...base, level: levelForScore(score), score };
}

function addForecast(input: RiskInput, contributions: RiskContribution[], notes: RiskNote[]): ForecastStatus {
  const { forecast, now } = input;
  if (forecast === null) {
    const reason = input.forecastError ? `: ${input.forecastError}` : "";
    notes.push({ code: "FORECAST_UNAVAILABLE", message: `Forecast unavailable${reason}` });
    return "UNAVAILABLE";
  }
  if (
    !isValidVisibility(forecast.visibilityMeters) ||
    !isIsoTime(forecast.fetchedAt) ||
    !isIsoTime(forecast.validTime)
  ) {
    notes.push({ code: "FORECAST_INVALID", message: "Forecast had no valid visibility value; not used" });
    return "UNAVAILABLE";
  }
  const age = ageMinutes(forecast.fetchedAt, now);
  if (age > FORECAST_MAX_FETCH_AGE_MIN || age < -CLOCK_TOLERANCE_MIN) {
    notes.push({ code: "FORECAST_STALE", message: `Forecast was last fetched ${age} min ago; not used` });
    return "STALE";
  }
  contributions.push({
    kind: "FORECAST",
    points: forecastPoints(forecast.visibilityMeters),
    ageMinutes: Math.max(0, age),
    ...forecast,
  });
  return "OK";
}

function addAirport(input: RiskInput, contributions: RiskContribution[], notes: RiskNote[]): void {
  const { airport, now } = input;
  if (airport === null) return;
  if (airport.distanceKm > AIRPORT_MAX_DISTANCE_KM) {
    notes.push({
      code: "AIRPORT_TOO_FAR",
      message: `${airport.name} airport is ${airport.distanceKm.toFixed(1)} km away; only airports within ${AIRPORT_MAX_DISTANCE_KM} km count`,
    });
    return;
  }
  if (!isValidVisibility(airport.visibilityMeters) || !isIsoTime(airport.observedAt)) {
    notes.push({ code: "AIRPORT_INVALID", message: `${airport.name} airport reading had no valid visibility; not used` });
    return;
  }
  const age = ageMinutes(airport.observedAt, now);
  if (age < -CLOCK_TOLERANCE_MIN) {
    notes.push({ code: "AIRPORT_IN_FUTURE", message: `${airport.name} airport reading is later than now; not used` });
    return;
  }
  if (age >= AIRPORT_MAX_AGE_MIN) {
    notes.push({ code: "AIRPORT_STALE", message: `${airport.name} airport reading is ${age} min old; not used` });
    return;
  }
  contributions.push({
    kind: "AIRPORT",
    points: airportPoints(airport.visibilityMeters),
    ageMinutes: Math.max(0, age),
    ...airport,
  });
}

function addReport(input: RiskInput, contributions: RiskContribution[], notes: RiskNote[]): void {
  const { report, now } = input;
  if (report === null) return;
  const age = isIsoTime(report.reportedAt) ? ageMinutes(report.reportedAt, now) : Number.POSITIVE_INFINITY;
  if (age < -CLOCK_TOLERANCE_MIN) {
    notes.push({ code: "REPORT_IN_FUTURE", message: "The latest report is later than now; not used" });
    return;
  }
  if (age > REPORT_MAX_AGE_MIN) {
    notes.push({ code: "REPORT_STALE", message: `The latest report is older than ${REPORT_MAX_AGE_MIN} min; not used` });
    return;
  }
  const clamped = Math.max(0, age);
  contributions.push({
    kind: "REPORT",
    points: reportPoints(report.reportType, clamped),
    ageMinutes: clamped,
    ...report,
  });
}
