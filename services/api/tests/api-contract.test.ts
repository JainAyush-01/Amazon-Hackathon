import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { API_ROUTE_KEYS, EVALUATE_ROUTE_KEYS, VOICE_ROUTE_KEYS } from "../src/routes";
import { createTestApp } from "./helpers";

describe("API contract", () => {
  it("rejects bad input with clear 400s and unknown things with 404s", async () => {
    const app = await createTestApp();
    const cases: [string, string, unknown, number, string][] = [
      ["POST", "/routes/route-9/reports", { segmentId: "seg-banthara", reportType: "CLEAR" }, 404, "NOT_FOUND"],
      ["POST", "/routes/route-1/reports", { segmentId: "seg-west-colony", reportType: "CLEAR" }, 404, "NOT_FOUND"],
      ["POST", "/routes/route-1/reports", { segmentId: "seg-banthara", reportType: "SMOG" }, 400, "VALIDATION_ERROR"],
      ["POST", "/routes/route-1/status", { status: "DELAYED" }, 400, "VALIDATION_ERROR"],
      ["GET", "/routes/ROUTE-1", undefined, 400, "VALIDATION_ERROR"],
      ["GET", "/parent/7", undefined, 404, "NOT_FOUND"],
      ["GET", "/parent/seven", undefined, 400, "VALIDATION_ERROR"],
      ["GET", "/routes/route-1/announcements?after=yesterday", undefined, 400, "VALIDATION_ERROR"],
      ["GET", "/nowhere", undefined, 404, "NOT_FOUND"],
    ];
    for (const [method, url, body, status, code] of cases) {
      const response = await app.call(method, url, body);
      expect([url, response.status, response.body.error.code]).toEqual([url, status, code]);
    }
    const message = (await app.call("POST", "/routes/route-1/reports", { segmentId: "seg-banthara", reportType: "SMOG" })).body.error.message;
    expect(message).toMatch(/^reportType: /);
  });

  it("refuses broken JSON", async () => {
    const app = await createTestApp();
    const { dispatch } = await import("../src/local/dispatch");
    const result = await dispatch({ method: "POST", url: "/routes/route-1/reports", body: "{not json" }, app.ctx);
    expect(result.statusCode).toBe(400);
    expect(JSON.parse(result.body ?? "{}").error.code).toBe("INVALID_JSON");
  });

  it("keeps demo controls behind the demo key", async () => {
    const app = await createTestApp();
    expect((await app.call("POST", "/mode", { mode: "LIVE" })).status).toBe(403);
    expect((await app.call("POST", "/demo/reset", undefined, { "x-demo-key": "wrong-key-wrong-key-123" })).status).toBe(403);
    expect((await app.demo("POST", "/mode", { mode: "REPLAY", replayTime: "2026-12-18T01:00:00Z" })).body.clock.now).toBe(
      "2026-12-18T01:00:00.000Z",
    );
  });

  it("clamps replay jumps to the 05:00-08:30 IST window", async () => {
    const app = await createTestApp();
    const { body } = await app.demo("POST", "/mode", { mode: "REPLAY", replayTime: "2026-12-18T06:00:00Z" });
    expect(body.clock.now).toBe("2026-12-18T03:00:00.000Z");
  });

  it("says plainly when the demo data has not been loaded", async () => {
    const app = await createTestApp({ seed: false });
    const { status, body } = await app.call("GET", "/board");
    expect(status).toBe(503);
    expect(body.error.code).toBe("NOT_SEEDED");
  });

  it("declares exactly the routes the Lambda functions serve in the SAM template", () => {
    const template = readFileSync(new URL("../../../infra/template.yaml", import.meta.url), "utf8");
    const declared = [...template.matchAll(/Path: "([^"]+)", Method: (\w+)/g)].map(([, path, method]) => `${method} ${path}`);
    expect(declared.sort()).toEqual([...API_ROUTE_KEYS, ...EVALUATE_ROUTE_KEYS, ...VOICE_ROUTE_KEYS].sort());
  });
});
