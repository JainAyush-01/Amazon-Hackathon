import { PublishCommand, SNSClient } from "@aws-sdk/client-sns";
import { mockClient } from "aws-sdk-client-mock";
import { describe, expect, it } from "vitest";
import { SnsNotifier } from "../src/services/notifier";
import { latestMetar, parseOpenMeteoLocation } from "../src/services/providers";
import { DataStore } from "../src/store/data-store";
import { MemoryDriver } from "../src/store/memory-driver";
import { createTestApp, fakeFetch, jsonResponse } from "./helpers";

const FORECAST = "https://api.open-meteo.com/v1/forecast";
const META = "https://api.open-meteo.com/data/ecmwf_ifs/static/meta.json";
const METAR = "https://aviationweather.gov/api/data/metar";
const hour = (iso: string) => Date.parse(iso) / 1000;

/** One Open-Meteo location per demo segment (the request asks for all six at once). */
function openMeteoBody(visibility: number[]) {
  return Array.from({ length: 6 }, () => ({
    latitude: 26.74868,
    longitude: 80.840706,
    hourly: {
      time: [hour("2026-12-19T09:00:00Z"), hour("2026-12-19T10:00:00Z"), hour("2026-12-19T11:00:00Z")],
      visibility,
      relative_humidity_2m: [92, 95, 97],
    },
  }));
}

const metarBody = (raw: string, observedAt: string) => [{ icaoId: "VILK", obsTime: hour(observedAt), rawOb: raw }];

describe("live mode sources", () => {
  it("scores the ECMWF forecast and the airport report, names the model run and reuses the forecast for 10 minutes", async () => {
    const fetchImpl = fakeFetch({
      [FORECAST]: () => jsonResponse(openMeteoBody([3000, 2500, 2000])),
      [META]: () => jsonResponse({ last_run_initialisation_time: hour("2026-12-19T06:00:00Z") }),
      [METAR]: () => jsonResponse(metarBody("METAR VILK 190940Z 00000KT 0400 FG NSC 09/09 Q1018", "2026-12-19T09:40:00Z")),
    });
    const app = await createTestApp({ fetchImpl });
    await app.demo("POST", "/mode", { mode: "LIVE" });

    const board = (await app.call("GET", "/board")).body;
    expect(board.clock.mode).toBe("LIVE");
    const canal = board.risks.find((risk: any) => risk.segmentId === "seg-canal-bridge");
    expect(canal).toMatchObject({ level: "HIGH", score: 65, forecastStatus: "OK", mode: "LIVE" });
    expect(canal.contributions).toEqual([
      expect.objectContaining({ kind: "FORECAST", points: 40, visibilityMeters: 2500, modelRunTime: "2026-12-19T06:00:00.000Z" }),
      expect.objectContaining({ kind: "AIRPORT", points: 25, visibilityMeters: 400, icao: "VILK" }),
    ]);

    const forecastCalls = () => fetchImpl.urls.filter((url) => url.startsWith(FORECAST));
    expect(forecastCalls()).toHaveLength(1);
    expect(forecastCalls()[0]).toContain("models=ecmwf_ifs");
    await app.call("POST", "/evaluate");
    expect(forecastCalls()).toHaveLength(1);
  });

  it("scores the airport report and says the forecast is unavailable when Open-Meteo is down", async () => {
    const fetchImpl = fakeFetch({
      [FORECAST]: () => jsonResponse({ error: true, reason: "down" }, 503),
      [META]: () => jsonResponse({}, 503),
      [METAR]: () => jsonResponse(metarBody("METAR VILK 190930Z 00000KT 0050 FG VV/// 08/08 Q1016", "2026-12-19T09:30:00Z")),
    });
    const app = await createTestApp({ fetchImpl });
    await app.demo("POST", "/mode", { mode: "LIVE" });
    const risk = (await app.call("GET", "/board")).body.risks[0];
    expect(risk).toMatchObject({ level: "MODERATE", score: 40, forecastStatus: "UNAVAILABLE" });
    expect(risk.notes[0].message).toMatch(/^Forecast unavailable: the forecast service did not answer/);
  });

  it("shows UNKNOWN, never LOW, when every source is down", async () => {
    const down = () => Promise.reject(new Error("network unreachable"));
    const app = await createTestApp({ fetchImpl: fakeFetch({ [FORECAST]: down, [META]: down, [METAR]: down }) });
    await app.demo("POST", "/mode", { mode: "LIVE" });
    const risks = (await app.call("GET", "/board")).body.risks;
    expect(risks.every((risk: any) => risk.level === "UNKNOWN" && risk.score === null)).toBe(true);
  });

  it("takes the newest airport report that has a readable visibility", () => {
    const body = [
      { icaoId: "VILK", obsTime: hour("2026-12-19T09:00:00Z"), rawOb: "METAR VILK 190900Z 00000KT 0100 FG Q1016" },
      { icaoId: "VILK", obsTime: hour("2026-12-19T09:30:00Z"), rawOb: "METAR VILK 190930Z 00000KT 0300 BR Q1016" },
      { icaoId: "VILK", obsTime: hour("2026-12-19T10:00:00Z"), rawOb: "METAR VILK 191000Z NIL" },
    ];
    expect(latestMetar(body, "VILK")).toMatchObject({ visibilityMeters: 300, observedAt: "2026-12-19T09:30:00.000Z" });
    expect(latestMetar(null, "VILK")).toBeNull();
    expect(() => parseOpenMeteoLocation({ latitude: 1, longitude: 2, hourly: { time: [1] } }, null, "2026-12-19T10:00:00Z")).toThrow();
  });
});

describe("SNS email", () => {
  it("stops at the daily cap and starts again the next day", async () => {
    const sns = mockClient(SNSClient);
    sns.on(PublishCommand).resolves({ MessageId: "m-1" });
    const notifier = new SnsNotifier(new SNSClient({ region: "ap-south-1" }), "arn:aws:sns:ap-south-1:123456789012:alerts", new DataStore(new MemoryDriver()), 2);
    const message = { subject: "RaahRakshak: Bus 2 delayed 30 min", body: "test", audience: "all" as const };

    const day1 = [];
    for (let i = 0; i < 3; i++) day1.push(await notifier.send(message, "2026-12-19T10:00:00.000Z"));
    expect(day1).toEqual(["PUBLISHED", "PUBLISHED", "DAILY_CAP_REACHED"]);
    expect(await notifier.send(message, "2026-12-20T10:00:00.000Z")).toBe("PUBLISHED");

    const calls = sns.commandCalls(PublishCommand);
    expect(calls).toHaveLength(3);
    expect(calls[0]!.args[0].input.MessageAttributes).toEqual({ audience: { DataType: "String", StringValue: "all" } });
    sns.restore();
  });
});
