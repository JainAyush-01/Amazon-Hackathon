import { describe, expect, it } from "vitest";
import { findAirport, nearestAirport } from "../src/airports";
import { REPLAY_DEFAULT_TIME, REPLAY_WINDOW } from "../src/demo/fixture-types";
import { replayAirportReading, replayForecast, replayNow } from "../src/demo/replay";
import { DEMO_ROUTES, DEMO_SCHOOL, DEMO_SEGMENTS, SHARED_SEGMENT_ID, findDemoSegment, routesUsingSegment } from "../src/demo/school";
import { distanceKm, distanceMeters } from "../src/geo";
import { calculateSegmentRisk } from "../src/risk-engine";
import { assembleRiskInput } from "../src/risk-input";
import type { Report } from "../src/types";

describe("demo routes", () => {
  it("are ordered chains of known segments, starting at the depot and joined end to start", () => {
    for (const route of DEMO_ROUTES) {
      const segments = route.segmentIds.map((id) => findDemoSegment(id));
      expect(segments.every(Boolean)).toBe(true);
      expect(route.segmentIds.length).toBeGreaterThanOrEqual(3);
      expect(distanceMeters(route.depot, segments[0]!.path[0]!)).toBeLessThan(1);
      for (let i = 1; i < segments.length; i++) {
        const previousEnd = segments[i - 1]!.path.at(-1)!;
        expect(distanceMeters(previousEnd, segments[i]!.path[0]!)).toBeLessThan(1);
      }
      expect(distanceMeters(segments.at(-1)!.path.at(-1)!, DEMO_SCHOOL.location)).toBeLessThan(1);
    }
  });

  it("share the canal-bridge stretch, so one bus's report covers both", () => {
    expect(routesUsingSegment(SHARED_SEGMENT_ID).map((route) => route.routeId)).toEqual(["route-1", "route-2"]);
  });

  it("lie within 25 km of Lucknow airport, so its reading applies to every segment", () => {
    for (const segment of DEMO_SEGMENTS) {
      expect(nearestAirport(segment.midpoint)?.airport.icao).toBe("VILK");
      expect(segment.name.hi.length).toBeGreaterThan(0);
    }
  });

  it("finds no fog-belt airport within 25 km of Bhopal", () => {
    expect(nearestAirport({ lat: 23.26, lon: 77.41 })).toBeNull();
    expect(distanceKm(findAirport("VILK")!.location, DEMO_SCHOOL.location)).toBeLessThan(5);
  });
});

describe("Dec 18 replay", () => {
  const ist = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return new Date(Date.UTC(2026, 11, 17, 18, 30) + ((h ?? 0) * 60 + (m ?? 0)) * 60_000).toISOString();
  };

  it("runs the clock from the anchor at real speed and stops at 08:30 IST", () => {
    const anchor = { replayTime: REPLAY_DEFAULT_TIME, realTime: "2026-12-19T10:00:00.000Z" };
    expect(replayNow(anchor, "2026-12-19T10:35:00.000Z")).toBe(ist("06:05"));
    expect(replayNow(anchor, "2026-12-19T18:00:00.000Z")).toBe(REPLAY_WINDOW.end);
  });

  it("uses the forecast run that was published by then", () => {
    expect(replayForecast(SHARED_SEGMENT_ID, ist("05:30"))?.modelRunTime).toBe("2026-12-17T12:00:00.000Z");
    expect(replayForecast(SHARED_SEGMENT_ID, ist("06:00"))?.modelRunTime).toBe("2026-12-17T18:00:00.000Z");
  });

  it("uses the latest airport report issued by then", () => {
    expect(replayAirportReading("VILK", ist("05:44"))).toMatchObject({ observedAt: ist("05:30"), visibilityMeters: 50 });
    expect(replayAirportReading("VIDP", ist("05:44"))).toBeNull();
  });

  it("reproduces the worked example: MODERATE at 05:30, HIGH on the canal bridge after the 06:05 report", () => {
    const evaluate = (segmentId: string, now: string, latestReport: Report | null) => {
      const segment = findDemoSegment(segmentId)!;
      return calculateSegmentRisk(
        assembleRiskInput({
          now,
          segment,
          forecast: replayForecast(segmentId, now),
          airportReading: replayAirportReading("VILK", now),
          latestReport,
        }),
      );
    };

    for (const segment of DEMO_SEGMENTS) {
      expect(evaluate(segment.segmentId, ist("05:30"), null)).toMatchObject({ score: 40, level: "MODERATE" });
    }

    const denseFog: Report = {
      reportId: "replay-1",
      segmentId: SHARED_SEGMENT_ID,
      routeId: "route-1",
      reportType: "DENSE_FOG",
      reporterRole: "ATTENDANT",
      reportedAt: ist("06:05"),
      mode: "REPLAY",
      isSimulated: true,
    };
    const atBridge = evaluate(SHARED_SEGMENT_ID, ist("06:08"), denseFog);
    expect(atBridge).toMatchObject({ score: 100, level: "HIGH" });
    expect(atBridge.contributions.map((part) => [part.kind, part.points])).toEqual([
      ["FORECAST", 0],
      ["AIRPORT", 40],
      ["REPORT", 60],
    ]);
  });
});
