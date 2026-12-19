import type { ForecastPoint, LatLon } from "../types";

/** Replay of Thu Dec 18, 2026 at Lucknow, 05:00-08:30 IST. */
export const REPLAY_DATE = "2026-12-18";
export const REPLAY_WINDOW = {
  start: "2026-12-17T23:30:00.000Z",
  end: "2026-12-18T03:00:00.000Z",
} as const;
/** 05:30 IST, where the demo story starts. */
export const REPLAY_DEFAULT_TIME = "2026-12-18T00:00:00.000Z";

/** ECMWF IFS runs appear on Open-Meteo about 6.5 hours after they start (measured in our backtest). */
export const ECMWF_PUBLISH_DELAY_MIN = 390;
/** The runs a dispatcher could have had during the replay window: 12 UTC (out by 00:00 IST) and 18 UTC (out by 06:00 IST). */
export const REPLAY_RUN_TIMES = ["2026-12-17T12:00:00.000Z", "2026-12-17T18:00:00.000Z"] as const;

export interface DemoGeometry {
  source: string;
  school: LatLon;
  depots: Record<string, LatLon>;
  segments: { segmentId: string; path: LatLon[] }[];
}

export interface ReplayRun {
  runTime: string;
  availableAt: string;
  segments: Record<string, { grid: LatLon; points: ForecastPoint[] }>;
}

export interface ReplayObservation {
  observedAt: string;
  visibilityMeters: number;
  raw: string;
}

export interface ReplayFixture {
  date: string;
  generatedOn: string;
  sources: string[];
  runs: ReplayRun[];
  airport: { icao: string; observations: ReplayObservation[] };
}
