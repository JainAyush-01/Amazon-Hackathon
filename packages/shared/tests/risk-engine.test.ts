import { describe, expect, it } from "vitest";
import {
  airportPoints,
  calculateSegmentRisk,
  forecastPoints,
  levelForScore,
  reportPoints,
  type RiskInput,
} from "../src/risk-engine";
import type { ReportType } from "../src/types";

const NOW = "2026-12-18T00:35:00.000Z";
const minutesBefore = (minutes: number) => new Date(Date.parse(NOW) - minutes * 60_000).toISOString();

const forecast = (visibilityMeters: number, fetchedMinutesAgo = 5) => ({
  visibilityMeters,
  validTime: "2026-12-18T01:00:00.000Z",
  fetchedAt: minutesBefore(fetchedMinutesAgo),
  modelRunTime: "2026-12-17T18:00:00.000Z",
  relativeHumidity: 85,
});

const airport = (visibilityMeters: number, minutesOld = 5, distanceKm = 3.4) => ({
  icao: "VILK",
  name: "Lucknow",
  distanceKm,
  visibilityMeters,
  observedAt: minutesBefore(minutesOld),
});

const report = (reportType: ReportType, minutesOld: number) => ({
  reportId: "report-1",
  reportType,
  reportedAt: minutesBefore(minutesOld),
  reporterRole: "ATTENDANT" as const,
  routeId: "route-1",
  isSimulated: false,
});

const input = (parts: Partial<RiskInput>): RiskInput => ({
  now: NOW,
  forecast: null,
  airport: null,
  report: null,
  ...parts,
});

describe("rules v2 point tables", () => {
  it.each([
    [0, 70],
    [999, 70],
    [1000, 40],
    [2999, 40],
    [3000, 15],
    [4999, 15],
    [5000, 0],
    [24_000, 0],
  ])("forecast visibility %i m scores %i", (meters, points) => {
    expect(forecastPoints(meters)).toBe(points);
  });

  it.each([
    [50, 40],
    [199, 40],
    [200, 25],
    [499, 25],
    [500, 10],
    [999, 10],
    [1000, 0],
  ])("airport visibility %i m scores %i", (meters, points) => {
    expect(airportPoints(meters)).toBe(points);
  });

  it.each<[ReportType, number[]]>([
    ["DENSE_FOG", [60, 60, 45, 45, 25, 25, 0]],
    ["POOR_VISIBILITY", [40, 40, 30, 30, 15, 15, 0]],
    ["LIGHT_FOG", [15, 15, 10, 10, 5, 5, 0]],
    ["CLEAR", [-20, -20, -10, -10, 0, 0, 0]],
  ])("%s at 0, 15, 16, 60, 61, 120 and 121 minutes old", (type, expected) => {
    expect([0, 15, 16, 60, 61, 120, 121].map((age) => reportPoints(type, age))).toEqual(expected);
  });

  it("puts HIGH at 60 and MODERATE at 30", () => {
    expect([0, 29, 30, 59, 60, 100].map(levelForScore)).toEqual(["LOW", "LOW", "MODERATE", "MODERATE", "HIGH", "HIGH"]);
  });
});

describe("calculateSegmentRisk", () => {
  it("adds every fresh input and lists each one as a contribution", () => {
    const result = calculateSegmentRisk(
      input({ forecast: forecast(2000), airport: airport(300), report: report("LIGHT_FOG", 10) }),
    );
    expect(result).toMatchObject({ score: 80, level: "HIGH", forecastStatus: "OK", algorithmVersion: "v2", evaluatedAt: NOW });
    expect(result.contributions.map((part) => [part.kind, part.points])).toEqual([
      ["FORECAST", 40],
      ["AIRPORT", 25],
      ["REPORT", 15],
    ]);
  });

  it("keeps the score between 0 and 100", () => {
    expect(calculateSegmentRisk(input({ forecast: forecast(500), airport: airport(50), report: report("DENSE_FOG", 0) })).score).toBe(100);
    expect(calculateSegmentRisk(input({ forecast: forecast(8000), report: report("CLEAR", 5) }))).toMatchObject({ score: 0, level: "LOW" });
  });

  it("lets a fresh dense-fog report reach HIGH against a clear forecast", () => {
    expect(calculateSegmentRisk(input({ forecast: forecast(5440), report: report("DENSE_FOG", 3) }))).toMatchObject({
      score: 60,
      level: "HIGH",
    });
  });

  it("is UNKNOWN, never LOW, when there is no evidence at all", () => {
    const result = calculateSegmentRisk(input({}));
    expect(result).toMatchObject({ level: "UNKNOWN", score: null, forecastStatus: "UNAVAILABLE" });
    expect(result.notes.map((note) => note.code)).toEqual(["FORECAST_UNAVAILABLE", "NO_FRESH_EVIDENCE"]);
  });

  it("is UNKNOWN when the forecast is stale and nothing else is fresh", () => {
    const result = calculateSegmentRisk(
      input({ forecast: forecast(800, 61), airport: airport(50, 60), report: report("DENSE_FOG", 121) }),
    );
    expect(result).toMatchObject({ level: "UNKNOWN", score: null, forecastStatus: "STALE" });
    expect(result.notes.map((note) => note.code)).toEqual(["FORECAST_STALE", "AIRPORT_STALE", "REPORT_STALE", "NO_FRESH_EVIDENCE"]);
  });

  it("still uses a forecast fetched exactly 60 minutes ago and an airport reading 59 minutes old", () => {
    const result = calculateSegmentRisk(input({ forecast: forecast(2000, 60), airport: airport(50, 59) }));
    expect(result).toMatchObject({ score: 80, forecastStatus: "OK" });
  });

  it("scores the observations and says so when the forecast fails", () => {
    const result = calculateSegmentRisk(input({ forecastError: "timeout after 5 s", airport: airport(50, 10) }));
    expect(result).toMatchObject({ score: 40, level: "MODERATE", forecastStatus: "UNAVAILABLE" });
    expect(result.notes[0]).toEqual({ code: "FORECAST_UNAVAILABLE", message: "Forecast unavailable: timeout after 5 s" });
  });

  it("treats a non-numeric forecast visibility as unavailable", () => {
    const result = calculateSegmentRisk(input({ forecast: forecast(Number.NaN) }));
    expect(result.level).toBe("UNKNOWN");
    expect(result.notes[0]?.code).toBe("FORECAST_INVALID");
  });

  it("ignores airports more than 25 km away", () => {
    const result = calculateSegmentRisk(input({ forecast: forecast(5440), airport: airport(50, 5, 30.2) }));
    expect(result).toMatchObject({ score: 0, level: "LOW" });
    expect(result.notes[0]?.code).toBe("AIRPORT_TOO_FAR");
  });

  it("ignores reports from later than now, as when the replay clock is moved back", () => {
    const later = { ...report("DENSE_FOG", 0), reportedAt: new Date(Date.parse(NOW) + 10 * 60_000).toISOString() };
    const result = calculateSegmentRisk(input({ forecast: forecast(5440), report: later }));
    expect(result).toMatchObject({ score: 0, level: "LOW" });
    expect(result.notes[0]?.code).toBe("REPORT_IN_FUTURE");
  });

  it("rejects a malformed clock", () => {
    expect(() => calculateSegmentRisk(input({ now: "06:05" }))).toThrow(RangeError);
  });
});
