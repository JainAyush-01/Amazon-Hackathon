import type { BusStatus, LocalizedText, ReporterRole, ReportType, RiskLevel } from "./types";

export const REPORT_LABELS: Record<ReportType, LocalizedText> = {
  DENSE_FOG: { en: "Dense fog", hi: "घना कोहरा" },
  POOR_VISIBILITY: { en: "Poor visibility", hi: "कम दिखाई दे रहा है" },
  LIGHT_FOG: { en: "Light fog", hi: "हल्का कोहरा" },
  CLEAR: { en: "Clear", hi: "साफ़ है" },
};

export const LEVEL_LABELS: Record<RiskLevel, LocalizedText> = {
  LOW: { en: "Low", hi: "कम" },
  MODERATE: { en: "Moderate", hi: "मध्यम" },
  HIGH: { en: "High", hi: "ज़्यादा" },
  UNKNOWN: { en: "Unknown", hi: "पता नहीं" },
};

export const STATUS_LABELS: Record<BusStatus, LocalizedText> = {
  ON_TIME: { en: "On time", hi: "समय पर" },
  DELAYED: { en: "Delayed", hi: "देर से" },
  CANCELLED: { en: "Cancelled", hi: "रद्द" },
};

export const ROLE_LABELS: Record<ReporterRole, LocalizedText> = {
  ATTENDANT: { en: "Attendant", hi: "अटेंडेंट" },
  DRIVER: { en: "Driver", hi: "ड्राइवर" },
};
