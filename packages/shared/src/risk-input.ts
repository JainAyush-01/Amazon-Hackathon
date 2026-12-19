import { nearestAirport } from "./airports";
import { pickForecastPoint } from "./forecast";
import type { RiskInput } from "./risk-engine";
import type { AirportReading, ForecastSnapshot, Report, Segment } from "./types";

export interface SegmentEvidence {
  now: string;
  segment: Segment;
  /** The latest forecast fetched for the segment, or null if the fetch failed. */
  forecast: ForecastSnapshot | null;
  forecastError?: string | null;
  /** The latest reading from the airport nearest the segment, if there is one. */
  airportReading: AirportReading | null;
  latestReport: Report | null;
}

/** Turns raw evidence for one segment into the risk engine's input: picks the forecast hour and checks the airport. */
export function assembleRiskInput(evidence: SegmentEvidence): RiskInput {
  const { now, segment, forecast, airportReading, latestReport } = evidence;

  const point = forecast ? pickForecastPoint(forecast.points, now) : null;
  const forecastError =
    evidence.forecastError ?? (forecast && !point ? "no forecast hour with a valid visibility near now" : null);

  const nearest = nearestAirport(segment.midpoint);
  const airport =
    nearest && airportReading && airportReading.icao === nearest.airport.icao
      ? {
          icao: nearest.airport.icao,
          name: nearest.airport.name.en,
          distanceKm: Math.round(nearest.distanceKm * 10) / 10,
          visibilityMeters: airportReading.visibilityMeters,
          observedAt: airportReading.observedAt,
        }
      : null;

  return {
    now,
    forecast:
      forecast && point
        ? {
            visibilityMeters: point.visibilityMeters,
            validTime: point.validTime,
            fetchedAt: forecast.fetchedAt,
            modelRunTime: forecast.modelRunTime,
            relativeHumidity: point.relativeHumidity,
          }
        : null,
    forecastError,
    airport,
    report: latestReport
      ? {
          reportId: latestReport.reportId,
          reportType: latestReport.reportType,
          reportedAt: latestReport.reportedAt,
          reporterRole: latestReport.reporterRole,
          routeId: latestReport.routeId,
          isSimulated: latestReport.isSimulated,
        }
      : null,
  };
}
