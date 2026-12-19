import type { ClockView, ModeState } from "./api-types";
import { REPLAY_DEFAULT_TIME, REPLAY_WINDOW } from "./demo/fixture-types";
import { clampToReplayWindow, replayNow } from "./demo/replay";
import type { RiskLevel } from "./types";

/** A fresh deployment opens on the Dec 18 replay, paused at 05:30 IST. */
export function defaultModeState(realNow: string): ModeState {
  return { mode: "REPLAY", replayTime: REPLAY_DEFAULT_TIME, running: false, anchorRealTime: realNow, updatedAt: realNow };
}

export function effectiveNow(state: ModeState, realNow: string): string {
  if (state.mode === "LIVE") return realNow;
  if (!state.running) return clampToReplayWindow(state.replayTime);
  return replayNow({ replayTime: state.replayTime, realTime: state.anchorRealTime }, realNow);
}

export function clockView(state: ModeState, realNow: string): ClockView {
  const replay = state.mode === "REPLAY";
  return {
    mode: state.mode,
    now: effectiveNow(state, realNow),
    running: replay && state.running,
    replayWindow: replay ? { start: REPLAY_WINDOW.start, end: REPLAY_WINDOW.end } : null,
  };
}

const LEVEL_RANK: Record<RiskLevel, number> = { LOW: 0, UNKNOWN: 1, MODERATE: 2, HIGH: 3 };

/** The most serious level; UNKNOWN outranks LOW because missing data needs a look. */
export function highestRiskLevel(levels: readonly RiskLevel[]): RiskLevel {
  return levels.reduce<RiskLevel>((worst, level) => (LEVEL_RANK[level] > LEVEL_RANK[worst] ? level : worst), "LOW");
}
