import { describe, expect, it } from "vitest";
import { createReportSchema, setModeSchema, updateStatusSchema } from "../src/schemas";

describe("createReportSchema", () => {
  it("defaults the reporter to the attendant", () => {
    expect(createReportSchema.parse({ segmentId: "seg-canal-bridge", reportType: "DENSE_FOG" })).toEqual({
      segmentId: "seg-canal-bridge",
      reportType: "DENSE_FOG",
      reporterRole: "ATTENDANT",
    });
  });

  it("rejects unknown report types and client timestamps", () => {
    expect(createReportSchema.safeParse({ segmentId: "seg-canal-bridge", reportType: "SMOG" }).success).toBe(false);
    expect(
      createReportSchema.safeParse({
        segmentId: "seg-canal-bridge",
        reportType: "DENSE_FOG",
        reportedAt: "2026-12-18T00:35:00.000Z",
      }).success,
    ).toBe(false);
  });
});

describe("updateStatusSchema", () => {
  it("needs minutes for a delay and refuses them otherwise", () => {
    expect(updateStatusSchema.safeParse({ status: "DELAYED" }).success).toBe(false);
    expect(updateStatusSchema.safeParse({ status: "ON_TIME", delayMinutes: 10 }).success).toBe(false);
    expect(updateStatusSchema.parse({ status: "DELAYED", delayMinutes: 30 })).toEqual({
      status: "DELAYED",
      delayMinutes: 30,
      reasonCode: "FOG",
    });
  });

  it("caps a delay at three hours", () => {
    expect(updateStatusSchema.safeParse({ status: "DELAYED", delayMinutes: 181 }).success).toBe(false);
  });
});

describe("setModeSchema", () => {
  it("accepts a replay jump to an exact time", () => {
    expect(setModeSchema.parse({ mode: "REPLAY", replayTime: "2026-12-18T00:35:00Z" }).mode).toBe("REPLAY");
    expect(setModeSchema.safeParse({ mode: "PAUSED" }).success).toBe(false);
  });
});
