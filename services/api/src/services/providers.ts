import {
  ageMinutes,
  parseMetarVisibilityMeters,
  replayAirportReading,
  replayForecast,
  type AirportReading,
  type ForecastPoint,
  type ForecastSnapshot,
  type Segment,
} from "@raahrakshak/shared";
import type { DataStore } from "../store/data-store";

export const OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
export const OPEN_METEO_META_URL = "https://api.open-meteo.com/data/ecmwf_ifs/static/meta.json";
export const METAR_URL = "https://aviationweather.gov/api/data/metar";

const FETCH_TIMEOUT_MS = 5000;
const FORECAST_CACHE_MIN = 10;
const METAR_CACHE_MIN = 5;
const USER_AGENT = "RaahRakshak/1.0 (AWS Winter Hacks 2026, school-bus fog board)";

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface ForecastProvider {
  /** Forecast per segment. Throws when the source cannot be reached or answers nonsense. */
  forecasts(segments: readonly Segment[], now: string): Promise<Map<string, ForecastSnapshot>>;
}

export interface AirportProvider {
  /** The latest report from the airport, or null if it has none. Throws when the source cannot be reached. */
  latest(icao: string, now: string): Promise<AirportReading | null>;
}

/** Dec 18 replay: the ECMWF run that was published by the replay time. */
export class ReplayForecastProvider implements ForecastProvider {
  async forecasts(segments: readonly Segment[], now: string): Promise<Map<string, ForecastSnapshot>> {
    const result = new Map<string, ForecastSnapshot>();
    for (const segment of segments) {
      const snapshot = replayForecast(segment.segmentId, now);
      if (snapshot) result.set(segment.segmentId, snapshot);
    }
    return result;
  }
}

/** Dec 18 replay: Lucknow airport's real reports from that morning. */
export class ReplayAirportProvider implements AirportProvider {
  async latest(icao: string, now: string): Promise<AirportReading | null> {
    return replayAirportReading(icao, now);
  }
}

async function getJson(fetchImpl: FetchLike, url: string): Promise<unknown> {
  const response = await fetchImpl(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).host}`);
  if (response.status === 204) return null;
  return response.json();
}

function isFresh(storedAt: string, now: string, maxMinutes: number): boolean {
  const age = ageMinutes(storedAt, now);
  return age >= 0 && age < maxMinutes;
}

/** ECMWF IFS 9 km through Open-Meteo, asked for by model name. One request covers every segment. */
export class OpenMeteoForecastProvider implements ForecastProvider {
  constructor(
    private readonly store: DataStore,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  async forecasts(segments: readonly Segment[], now: string): Promise<Map<string, ForecastSnapshot>> {
    const result = new Map<string, ForecastSnapshot>();
    const missing: Segment[] = [];
    for (const segment of segments) {
      const cached = await this.store.cached<ForecastSnapshot>(`FORECAST#${segment.segmentId}`);
      if (cached && isFresh(cached.storedAt, now, FORECAST_CACHE_MIN)) result.set(segment.segmentId, cached.value);
      else missing.push(segment);
    }
    if (missing.length === 0) return result;

    const params = new URLSearchParams({
      latitude: missing.map((segment) => segment.midpoint.lat.toFixed(4)).join(","),
      longitude: missing.map((segment) => segment.midpoint.lon.toFixed(4)).join(","),
      models: "ecmwf_ifs",
      hourly: "visibility,relative_humidity_2m",
      past_hours: "2",
      forecast_hours: "6",
      timeformat: "unixtime",
      timezone: "GMT",
    });
    const [body, meta] = await Promise.all([
      getJson(this.fetchImpl, `${OPEN_METEO_FORECAST_URL}?${params}`),
      getJson(this.fetchImpl, OPEN_METEO_META_URL).catch(() => null),
    ]);
    const locations = Array.isArray(body) ? body : [body];
    if (locations.length !== missing.length) throw new Error("Open-Meteo returned the wrong number of locations");

    const modelRunTime = parseRunTime(meta);
    for (const [i, segment] of missing.entries()) {
      const snapshot = parseOpenMeteoLocation(locations[i], modelRunTime, now);
      result.set(segment.segmentId, snapshot);
      await this.store.putCached(`FORECAST#${segment.segmentId}`, snapshot, now);
    }
    return result;
  }
}

export function parseOpenMeteoLocation(location: unknown, modelRunTime: string | null, fetchedAt: string): ForecastSnapshot {
  const body = (location ?? {}) as {
    latitude?: unknown;
    longitude?: unknown;
    hourly?: { time?: unknown; visibility?: unknown; relative_humidity_2m?: unknown };
  };
  const times = body.hourly?.time;
  const visibility = body.hourly?.visibility;
  const humidity = body.hourly?.relative_humidity_2m;
  if (!Array.isArray(times) || !Array.isArray(visibility) || times.length === 0 || visibility.length !== times.length) {
    throw new Error("Open-Meteo response has no hourly visibility");
  }
  if (typeof body.latitude !== "number" || typeof body.longitude !== "number") {
    throw new Error("Open-Meteo response has no grid location");
  }
  const humidityValues: unknown[] = Array.isArray(humidity) && humidity.length === times.length ? humidity : [];
  const points: ForecastPoint[] = [];
  times.forEach((seconds, i) => {
    if (typeof seconds !== "number" || !Number.isFinite(seconds)) return;
    const value = visibility[i];
    const rh = humidityValues[i];
    points.push({
      validTime: new Date(seconds * 1000).toISOString(),
      visibilityMeters: typeof value === "number" && Number.isFinite(value) ? value : null,
      relativeHumidity: typeof rh === "number" && Number.isFinite(rh) ? rh : null,
    });
  });
  return { model: "ecmwf_ifs", gridLocation: { lat: body.latitude, lon: body.longitude }, modelRunTime, fetchedAt, points };
}

function parseRunTime(meta: unknown): string | null {
  const seconds = (meta as { last_run_initialisation_time?: unknown } | null)?.last_run_initialisation_time;
  return typeof seconds === "number" && Number.isFinite(seconds) ? new Date(seconds * 1000).toISOString() : null;
}

/** The airport's latest METAR from aviationweather.gov, called from Lambda only (their rate limit is per caller). */
export class AviationWeatherAirportProvider implements AirportProvider {
  constructor(
    private readonly store: DataStore,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  async latest(icao: string, now: string): Promise<AirportReading | null> {
    const cached = await this.store.cached<AirportReading | null>(`METAR#${icao}`);
    if (cached && isFresh(cached.storedAt, now, METAR_CACHE_MIN)) return cached.value;
    const params = new URLSearchParams({ ids: icao, format: "json", hours: "3" });
    const reading = latestMetar(await getJson(this.fetchImpl, `${METAR_URL}?${params}`), icao);
    await this.store.putCached(`METAR#${icao}`, reading, now);
    return reading;
  }
}

export function latestMetar(body: unknown, icao: string): AirportReading | null {
  if (body === null) return null;
  if (!Array.isArray(body)) throw new Error("aviationweather.gov returned an unexpected response");
  let latest: AirportReading | null = null;
  for (const entry of body) {
    const report = entry as { icaoId?: unknown; obsTime?: unknown; rawOb?: unknown };
    if (report.icaoId !== icao || typeof report.obsTime !== "number" || typeof report.rawOb !== "string") continue;
    const visibilityMeters = parseMetarVisibilityMeters(report.rawOb);
    if (visibilityMeters === null) continue;
    const observedAt = new Date(report.obsTime * 1000).toISOString();
    if (!latest || observedAt > latest.observedAt) latest = { icao, observedAt, visibilityMeters, raw: report.rawOb };
  }
  return latest;
}
