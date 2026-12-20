import { describe, expect, it } from "vitest";
import { boardFixture, riskRecord } from "../../test-fixtures";
import { summarize } from "./summary";

describe("summarize", () => {
  it("counts HIGH stretches, never-evaluated stretches as UNKNOWN, and buses not on time", () => {
    const board = boardFixture();
    board.risks = [
      riskRecord("seg-canal-bridge", "HIGH", 100),
      riskRecord("seg-banthara", "MODERATE", 40),
      riskRecord("seg-link-road", "UNKNOWN", null),
    ];
    board.routes[1]!.status = { ...board.routes[1]!.status, status: "DELAYED", delayMinutes: 30, reasonCode: "FOG" };

    expect(summarize(board)).toEqual({
      routes: 2,
      highSegments: 1,
      unknownSegments: 4,
      busesNotOnTime: 1,
      lastEvaluatedAt: "2026-12-18T00:35:00.000Z",
    });
  });
});
