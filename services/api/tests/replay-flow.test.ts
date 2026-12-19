import { describe, expect, it } from "vitest";
import { SIX_OH_FIVE, createTestApp } from "./helpers";

describe("Dec 18 replay, end to end through the API", () => {
  it("opens at 05:30 IST with every stretch MODERATE from Lucknow airport's 50 m", async () => {
    const app = await createTestApp();
    const { body } = await app.call("GET", "/board");
    expect(body.clock).toMatchObject({ mode: "REPLAY", now: "2026-12-18T00:00:00.000Z", running: false });
    expect(body.risks).toHaveLength(6);
    expect(body.risks.every((risk: any) => risk.level === "MODERATE" && risk.score === 40)).toBe(true);
    expect(body.routes.map((route: any) => route.status.status)).toEqual(["ON_TIME", "ON_TIME"]);
  });

  it("turns the shared canal bridge HIGH for both routes from one attendant tap, alerting once", async () => {
    const app = await createTestApp();
    await app.demo("POST", "/mode", { mode: "REPLAY", replayTime: SIX_OH_FIVE });

    const tap = await app.call("POST", "/routes/route-1/reports", { segmentId: "seg-canal-bridge", reportType: "DENSE_FOG" });
    expect(tap.status).toBe(201);
    expect(tap.body).toMatchObject({ duplicate: false, becameHigh: true, risk: { level: "HIGH", score: 100 } });
    expect(tap.body.report).toMatchObject({ reportedAt: SIX_OH_FIVE, isSimulated: true, mode: "REPLAY" });

    const notifications = (await app.call("GET", "/notifications")).body.notifications;
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({ type: "HIGH_RISK", routeIds: ["route-1", "route-2"], emailStatus: "PUBLISHED" });
    expect(app.notifier.sent).toEqual([expect.objectContaining({ audience: "dispatcher", subject: "RaahRakshak: HIGH fog risk at Canal bridge" })]);

    for (const routeId of ["route-1", "route-2"]) {
      const { announcements } = (await app.call("GET", `/routes/${routeId}/announcements`)).body;
      expect(announcements).toEqual([
        expect.objectContaining({ kind: "HIGH_RISK", playCount: 2, text: expect.objectContaining({ hi: "ध्यान दें: नहर पुल वाले हिस्से पर घना कोहरा, अभी-अभी बताया गया।" }) }),
      ]);
    }

    const second = await app.call("POST", "/routes/route-2/reports", { segmentId: "seg-canal-bridge", reportType: "POOR_VISIBILITY" });
    expect(second.body).toMatchObject({ becameHigh: false, risk: { level: "HIGH" } });
    expect((await app.call("GET", "/notifications")).body.notifications).toHaveLength(1);
  });

  it("stores a repeated tap within a minute once, and a later one again", async () => {
    const app = await createTestApp();
    const tap = { segmentId: "seg-banthara", reportType: "LIGHT_FOG" };
    const first = await app.call("POST", "/routes/route-1/reports", tap);
    const again = await app.call("POST", "/routes/route-1/reports", tap);
    expect(again.body).toMatchObject({ duplicate: true, report: { reportId: first.body.report.reportId } });
    app.advance(90);
    expect((await app.call("POST", "/routes/route-1/reports", tap)).body.duplicate).toBe(false);
  });

  it("tells driver and parents when a bus is delayed, in Hindi from the fixed templates", async () => {
    const app = await createTestApp();
    const delayed = await app.call("POST", "/routes/route-2/status", { status: "DELAYED", delayMinutes: 30, reasonCode: "FOG" });
    expect(delayed.body).toMatchObject({ changed: true, notification: { type: "STATUS_CHANGE", title: "Bus 2: Delayed 30 min" } });
    expect(delayed.body.announcement).toMatchObject({
      kind: "STATUS",
      playCount: 2,
      text: { hi: "रूट 2 की बस 30 मिनट देर से चलेगी। डिपो पर ही रुकें।" },
    });

    const parent = (await app.call("GET", "/parent/2")).body;
    expect(parent.message.hi).toBe("विंटर डेमो स्कूल: बस 2 कोहरे के कारण 30 मिनट देर से चलेगी।");
    expect(parent.status).toMatchObject({ status: "DELAYED", delayMinutes: 30, updatedAt: "2026-12-18T00:00:00.000Z" });
    expect(app.notifier.sent.at(-1)).toMatchObject({ audience: "all" });

    const unchanged = await app.call("POST", "/routes/route-2/status", { status: "DELAYED", delayMinutes: 30, reasonCode: "FOG" });
    expect(unchanged.body).toMatchObject({ changed: false, notification: null });
    expect(app.notifier.sent).toHaveLength(1);
  });

  it("briefs the driver on the stretches of his route that need care, in route order", async () => {
    const app = await createTestApp();
    await app.demo("POST", "/mode", { mode: "REPLAY", replayTime: SIX_OH_FIVE });
    await app.call("POST", "/routes/route-1/reports", { segmentId: "seg-canal-bridge", reportType: "DENSE_FOG" });
    const { announcement } = (await app.call("POST", "/routes/route-2/briefing")).body;
    expect(announcement).toMatchObject({ kind: "BRIEFING", playCount: 1 });
    expect(announcement.text.hi).toBe(
      "रूट 2: पश्चिमी कॉलोनी वाले हिस्से पर कोहरे का खतरा है। लिंक रोड वाले हिस्से पर कोहरे का खतरा है। " +
        "नहर पुल वाले हिस्से पर घना कोहरा है। स्कूल के पास वाले हिस्से पर कोहरे का खतरा है। धीरे चलें, लाइटें लो बीम पर रखें।",
    );
  });

  it("polls announcements by cursor so the driver phone hears each message once", async () => {
    const app = await createTestApp();
    const briefing = (await app.call("POST", "/routes/route-1/briefing")).body.announcement;
    await app.call("POST", "/routes/route-1/status", { status: "CANCELLED", reasonCode: "FOG" });
    const newer = (await app.call("GET", `/routes/route-1/announcements?after=${encodeURIComponent(briefing.cursor)}`)).body;
    expect(newer.announcements.map((a: any) => a.kind)).toEqual(["STATUS"]);
  });

  it("resets the replay to a clean 05:30", async () => {
    const app = await createTestApp();
    await app.call("POST", "/routes/route-1/reports", { segmentId: "seg-canal-bridge", reportType: "DENSE_FOG" });
    await app.call("POST", "/routes/route-1/status", { status: "CANCELLED", reasonCode: "FOG" });
    const reset = await app.demo("POST", "/demo/reset");
    expect(reset.body.cleared).toBeGreaterThan(0);
    const board = (await app.call("GET", "/board")).body;
    expect(board.risks.every((risk: any) => risk.level === "MODERATE")).toBe(true);
    expect(board.routes[0].status.status).toBe("ON_TIME");
    expect((await app.call("GET", "/notifications")).body.notifications).toEqual([]);
  });
});
