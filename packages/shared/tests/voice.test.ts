import { describe, expect, it } from "vitest";
import { DEMO_SCHOOL } from "../src/demo/school";
import { briefingText, highRiskText, parentStatusText, statusText } from "../src/voice";

const canalBridge = { en: "Canal bridge", hi: "नहर पुल" };
const schoolApproach = { en: "School approach", hi: "स्कूल के पास" };

describe("driver briefing", () => {
  it("matches the locked Hindi template for a dense-fog stretch", () => {
    expect(briefingText(2, [{ segmentName: canalBridge, level: "HIGH", denseFogReported: true }], "hi")).toBe(
      "रूट 2: नहर पुल वाले हिस्से पर घना कोहरा है। धीरे चलें, लाइटें लो बीम पर रखें।",
    );
  });

  it("names every alerted stretch in route order", () => {
    const alerts = [
      { segmentName: canalBridge, level: "HIGH" as const, denseFogReported: false },
      { segmentName: schoolApproach, level: "MODERATE" as const, denseFogReported: false },
    ];
    expect(briefingText(1, alerts, "en")).toBe(
      "Route 1: high fog risk on the Canal bridge stretch. Fog risk on the School approach stretch. Drive slowly, lights on low beam.",
    );
  });

  it("says there is no alert when nothing is MODERATE or HIGH", () => {
    expect(briefingText(1, [], "hi")).toBe("रूट 1: अभी रूट पर कोहरे की कोई चेतावनी नहीं है।");
    expect(briefingText(1, [], "en")).toBe("Route 1: no fog alert on the route right now.");
  });
});

describe("new HIGH alert", () => {
  it("names the report and its age", () => {
    expect(highRiskText(canalBridge, { reportType: "DENSE_FOG", ageMinutes: 8 }, "hi")).toBe(
      "ध्यान दें: नहर पुल वाले हिस्से पर घना कोहरा, 8 मिनट पहले बताया गया।",
    );
    expect(highRiskText(canalBridge, { reportType: "DENSE_FOG", ageMinutes: 1 }, "en")).toBe(
      "Attention: dense fog on the Canal bridge stretch, reported 1 minute ago.",
    );
  });

  it("falls back to a general warning when no fog report caused it", () => {
    expect(highRiskText(canalBridge, null, "hi")).toBe("ध्यान दें: नहर पुल वाले हिस्से पर कोहरे का खतरा ज़्यादा है।");
    expect(highRiskText(canalBridge, { reportType: "CLEAR", ageMinutes: 3 }, "en")).toBe(
      "Attention: high fog risk on the Canal bridge stretch.",
    );
  });
});

describe("status messages", () => {
  it("match the locked driver and parent templates", () => {
    expect(statusText(2, "DELAYED", 30, "hi")).toBe("रूट 2 की बस 30 मिनट देर से चलेगी। डिपो पर ही रुकें।");
    expect(parentStatusText(DEMO_SCHOOL.name, 2, "DELAYED", 30, "FOG", "hi")).toBe(
      "विंटर डेमो स्कूल: बस 2 कोहरे के कारण 30 मिनट देर से चलेगी।",
    );
    expect(parentStatusText(DEMO_SCHOOL.name, 2, "DELAYED", 30, "FOG", "en")).toBe(
      "Winter Demo School: Bus 2 will run 30 minutes late because of fog.",
    );
  });

  it("leave the reason out when it is not fog", () => {
    expect(parentStatusText(DEMO_SCHOOL.name, 1, "CANCELLED", null, "OTHER", "hi")).toBe("विंटर डेमो स्कूल: बस 1 आज नहीं चलेगी।");
    expect(statusText(1, "CANCELLED", null, "en")).toBe("Route 1's bus will not run today. Stay at the depot.");
  });
});
