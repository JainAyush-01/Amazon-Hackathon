import { describe, expect, it } from "vitest";
import { pickForecastPoint } from "../src/forecast";
import { parseMetarVisibilityMeters } from "../src/metar";
import type { ForecastPoint } from "../src/types";

const hour = (time: string, visibilityMeters: number | null): ForecastPoint => ({
  validTime: time,
  visibilityMeters,
  relativeHumidity: 90,
});

describe("pickForecastPoint", () => {
  const points = [
    hour("2026-12-17T23:00:00.000Z", 5440),
    hour("2026-12-18T00:00:00.000Z", 5420),
    hour("2026-12-18T01:00:00.000Z", null),
    hour("2026-12-18T02:00:00.000Z", 900),
  ];

  it("takes the hour nearest now", () => {
    expect(pickForecastPoint(points, "2026-12-18T00:10:00.000Z")?.visibilityMeters).toBe(5420);
  });

  it("takes the later hour when now is exactly between two", () => {
    expect(pickForecastPoint(points, "2026-12-17T23:30:00.000Z")?.validTime).toBe("2026-12-18T00:00:00.000Z");
  });

  it("skips hours without a valid visibility", () => {
    expect(pickForecastPoint(points, "2026-12-18T00:55:00.000Z")?.validTime).toBe("2026-12-18T00:00:00.000Z");
  });

  it("returns null when no hour is within 90 minutes", () => {
    expect(pickForecastPoint(points, "2026-12-18T06:00:00.000Z")).toBeNull();
  });
});

describe("parseMetarVisibilityMeters", () => {
  it.each([
    ["METAR VILK 180030Z 27004KT 0050 R27/0200 FG VV/// 08/08 Q1016 NOSIG", 50],
    ["METAR VILK 180100Z 28004KT 250V310 0100 R27/0250 R27M/0250 R09/0250 FG VV/// 08/08 Q1016 NOSIG", 100],
    ["SPECI VIDP 180045Z AUTO 00000KT 0150 FG VV001 09/09 Q1017", 150],
    ["METAR VIAR 180600Z 27005KT 9999 NSC 18/08 Q1016 NOSIG=", 10_000],
    ["METAR VIJP 180600Z 30006KT CAVOK 21/06 Q1015", 10_000],
    ["METAR KJFK 180051Z 31008KT 1/2SM FG OVC002 04/04 A3012", 805],
    ["METAR KJFK 180151Z 31008KT 1 1/2SM BR OVC004 04/04 A3012", 2414],
  ])("%s", (raw, meters) => {
    expect(parseMetarVisibilityMeters(raw)).toBe(meters);
  });

  it("returns null for a missing report or an unreadable one", () => {
    expect(parseMetarVisibilityMeters("METAR VILK 180000Z NIL=")).toBeNull();
    expect(parseMetarVisibilityMeters("not a metar")).toBeNull();
  });
});
