import {
  clockView,
  defaultModeState,
  type ClockView,
  type Mode,
  type ModeState,
  type SegmentEvaluation,
} from "@raahrakshak/shared";
import { HttpError } from "../http/respond";
import type { DataStore, SchoolData } from "../store/data-store";
import type { Notifier } from "./notifier";
import type { AirportProvider, ForecastProvider } from "./providers";

export interface EvaluationRequest {
  mode: Mode;
  /** Clock time to evaluate at: real time live, the replay clock in replay. */
  now: string;
  /** Omit to evaluate every segment of the school. */
  segmentIds?: string[];
  /** What asked for it, for the logs: report, refresh, briefing, mode_change, reset. */
  trigger: string;
}

export interface EvaluationOutcome {
  results: SegmentEvaluation[];
}

export interface ServiceContext {
  store: DataStore;
  schoolId: string;
  demoKey: string | null;
  notifier: Notifier;
  forecastProvider(mode: Mode): ForecastProvider;
  airportProvider(mode: Mode): AirportProvider;
  /** In-process locally; through the risk-evaluation Lambda on AWS. */
  evaluate(request: EvaluationRequest): Promise<EvaluationOutcome>;
  realNow(): string;
  newId(): string;
}

export interface Clock {
  state: ModeState;
  view: ClockView;
  now: string;
  realNow: string;
}

export async function loadClock(ctx: ServiceContext): Promise<Clock> {
  const realNow = ctx.realNow();
  const state = (await ctx.store.modeState()) ?? defaultModeState(realNow);
  const view = clockView(state, realNow);
  return { state, view, now: view.now, realNow };
}

export async function loadSchool(ctx: ServiceContext): Promise<SchoolData> {
  const data = await ctx.store.schoolData(ctx.schoolId);
  if (!data) throw new HttpError(503, "NOT_SEEDED", "Demo data is not loaded yet. Call POST /demo/seed with the demo key.");
  return data;
}
