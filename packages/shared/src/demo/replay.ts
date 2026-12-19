import type { AirportReading, ForecastSnapshot } from "../types";
import { REPLAY_WINDOW, type ReplayFixture } from "./fixture-types";
import { REPLAY_FIXTURE } from "./replay-dec18.generated";

export interface ReplayAnchor {
  /** Replay time at the moment the anchor was set. */
  replayTime: string;
  /** Real time at that moment; from here the replay clock runs at normal speed. */
  realTime: string;
}

const WINDOW_START = Date.parse(REPLAY_WINDOW.start);
const WINDOW_END = Date.parse(REPLAY_WINDOW.end);

export function isInReplayWindow(iso: string): boolean {
  const time = Date.parse(iso);
  return time >= WINDOW_START && time <= WINDOW_END;
}

export function clampToReplayWindow(iso: string): string {
  return new Date(Math.min(WINDOW_END, Math.max(WINDOW_START, Date.parse(iso)))).toISOString();
}

/** The replay clock: starts at the anchor, runs at real speed and stops at 08:30 IST. */
export function replayNow(anchor: ReplayAnchor, realNowIso: string): string {
  const elapsed = Math.max(0, Date.parse(realNowIso) - Date.parse(anchor.realTime));
  return clampToReplayWindow(new Date(Date.parse(anchor.replayTime) + elapsed).toISOString());
}

/** The newest run published by `nowIso`, as the system would have fetched it at that moment. */
export function replayForecast(
  segmentId: string,
  nowIso: string,
  fixture: ReplayFixture = REPLAY_FIXTURE,
): ForecastSnapshot | null {
  const now = Date.parse(nowIso);
  let run: ReplayFixture["runs"][number] | undefined;
  for (const candidate of fixture.runs) {
    if (Date.parse(candidate.availableAt) <= now && (!run || candidate.runTime > run.runTime)) run = candidate;
  }
  const segment = run?.segments[segmentId];
  if (!run || !segment) return null;
  return {
    model: "ecmwf_ifs",
    gridLocation: segment.grid,
    modelRunTime: run.runTime,
    fetchedAt: nowIso,
    points: segment.points,
  };
}

/** The latest airport report issued at or before `nowIso`. */
export function replayAirportReading(
  icao: string,
  nowIso: string,
  fixture: ReplayFixture = REPLAY_FIXTURE,
): AirportReading | null {
  if (icao !== fixture.airport.icao) return null;
  const now = Date.parse(nowIso);
  let latest: ReplayFixture["airport"]["observations"][number] | undefined;
  for (const observation of fixture.airport.observations) {
    if (Date.parse(observation.observedAt) <= now && (!latest || observation.observedAt > latest.observedAt)) {
      latest = observation;
    }
  }
  return latest
    ? { icao, observedAt: latest.observedAt, visibilityMeters: latest.visibilityMeters, raw: latest.raw }
    : null;
}
