import { randomUUID } from "node:crypto";
import type { ServiceContext } from "../services/context";
import { evaluateSegments } from "../services/evaluation";
import { DisabledNotifier, type Notifier } from "../services/notifier";
import {
  AviationWeatherAirportProvider,
  OpenMeteoForecastProvider,
  ReplayAirportProvider,
  ReplayForecastProvider,
  type FetchLike,
} from "../services/providers";
import { DataStore } from "../store/data-store";
import { MemoryDriver } from "../store/memory-driver";

export interface LocalOptions {
  demoKey?: string | null;
  notifier?: Notifier;
  fetchImpl?: FetchLike;
  realNow?: () => string;
  newId?: () => string;
}

/** The same services on an in-memory table, for tests and for building the web app without AWS. */
export function createLocalContext(options: LocalOptions = {}): ServiceContext {
  const store = new DataStore(new MemoryDriver());
  const live = {
    forecast: new OpenMeteoForecastProvider(store, options.fetchImpl),
    airport: new AviationWeatherAirportProvider(store, options.fetchImpl),
  };
  const replay = { forecast: new ReplayForecastProvider(), airport: new ReplayAirportProvider() };
  const ctx: ServiceContext = {
    store,
    schoolId: "school-winter-demo",
    demoKey: options.demoKey === undefined ? "local-demo-key" : options.demoKey,
    notifier: options.notifier ?? new DisabledNotifier(),
    forecastProvider: (mode) => (mode === "LIVE" ? live.forecast : replay.forecast),
    airportProvider: (mode) => (mode === "LIVE" ? live.airport : replay.airport),
    evaluate: (request) => evaluateSegments(ctx, request),
    realNow: options.realNow ?? (() => new Date().toISOString()),
    newId: options.newId ?? (() => randomUUID()),
  };
  return ctx;
}
