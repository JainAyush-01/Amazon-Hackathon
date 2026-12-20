import { highestRiskLevel, type LocalizedText, type RiskLevel, type RouteStatus } from "@raahrakshak/shared";

export type Tone = "low" | "moderate" | "high" | "unknown";

export interface DriverDisplay {
  tone: Tone;
  word: LocalizedText;
}

/** The single word the driver screen shows: the in-charge's decision first, otherwise the worst stretch ahead. */
export function driverDisplay(status: RouteStatus | undefined, levels: readonly RiskLevel[]): DriverDisplay {
  if (status?.status === "CANCELLED") return { tone: "high", word: { hi: "रद्द", en: "Cancelled" } };
  if (status?.status === "DELAYED") {
    return { tone: "moderate", word: { hi: "रुकें", en: `Wait: ${status.delayMinutes ?? 0} min late` } };
  }
  switch (highestRiskLevel(levels)) {
    case "HIGH":
      return { tone: "high", word: { hi: "सावधान", en: "High fog risk" } };
    case "MODERATE":
      return { tone: "moderate", word: { hi: "धीरे", en: "Fog risk: go slow" } };
    case "UNKNOWN":
      return { tone: "unknown", word: { hi: "जानकारी नहीं", en: "No fog data" } };
    case "LOW":
      return { tone: "low", word: { hi: "सामान्य", en: "No fog alert" } };
  }
}
