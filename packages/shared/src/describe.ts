import { REPORT_LABELS, ROLE_LABELS } from "./labels";
import type { RiskContribution } from "./risk-engine";
import { formatAge, formatIstDateTime, formatIstTime } from "./time";

export function formatVisibility(meters: number): string {
  if (meters >= 10_000) return "10 km or more";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatPoints(points: number): string {
  return points < 0 ? `${points}` : `+${points}`;
}

/** One line per input, naming its source and age, e.g. "Lucknow airport (VILK), 3.4 km away: 50 m, 12 min ago". */
export function describeContribution(part: RiskContribution): string {
  switch (part.kind) {
    case "FORECAST": {
      const run = part.modelRunTime ? `, run of ${formatIstDateTime(part.modelRunTime)}` : "";
      return `Forecast ${formatVisibility(part.visibilityMeters)} at ${formatIstTime(part.validTime)} (ECMWF IFS 9 km${run}), fetched ${formatAge(part.ageMinutes)}`;
    }
    case "AIRPORT":
      return `${part.name} airport (${part.icao}), ${part.distanceKm.toFixed(1)} km away: ${formatVisibility(part.visibilityMeters)}, ${formatAge(part.ageMinutes)}`;
    case "REPORT": {
      const who = `${ROLE_LABELS[part.reporterRole].en}${part.isSimulated ? " (simulated)" : ""}`;
      return `${who} report: ${REPORT_LABELS[part.reportType].en}, ${formatAge(part.ageMinutes)}`;
    }
  }
}
