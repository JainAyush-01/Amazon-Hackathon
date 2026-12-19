import { describe, expect, it } from "vitest";
import { describeContribution } from "../src/describe";
import { calculateSegmentRisk } from "../src/risk-engine";

describe("describeContribution", () => {
  it("names each input's source and age, with times in IST", () => {
    const now = "2026-12-18T00:35:00.000Z";
    const result = calculateSegmentRisk({
      now,
      forecast: {
        visibilityMeters: 5420,
        validTime: "2026-12-18T00:30:00.000Z",
        fetchedAt: now,
        modelRunTime: "2026-12-17T18:00:00.000Z",
        relativeHumidity: 81,
      },
      airport: { icao: "VILK", name: "Lucknow", distanceKm: 1.9, visibilityMeters: 50, observedAt: "2026-12-18T00:30:00.000Z" },
      report: {
        reportId: "r1",
        reportType: "DENSE_FOG",
        reportedAt: "2026-12-18T00:27:00.000Z",
        reporterRole: "ATTENDANT",
        routeId: "route-1",
        isSimulated: true,
      },
    });
    expect(result.contributions.map(describeContribution)).toEqual([
      "Forecast 5.4 km at 06:00 (ECMWF IFS 9 km, run of 17 Dec, 23:30), fetched just now",
      "Lucknow airport (VILK), 1.9 km away: 50 m, 5 min ago",
      "Attendant (simulated) report: Dense fog, 8 min ago",
    ]);
  });
});
