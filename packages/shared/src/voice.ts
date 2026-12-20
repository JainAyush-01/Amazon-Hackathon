import { REPORT_LABELS } from "./labels";
import type { BusStatus, Language, LocalizedText, ReportType, StatusReason } from "./types";

/**
 * Every spoken message comes from these fixed templates, filled with route, segment, minutes and reason.
 * Advice stays general (NHAI fog advisory): slow down, lights on.
 */

export type AnnouncementKind = "BRIEFING" | "HIGH_RISK" | "STATUS";

export const DRIVING_ADVICE: LocalizedText = {
  hi: "धीरे चलें, लाइटें लो बीम पर रखें।",
  en: "Drive slowly, lights on low beam.",
};

export interface BriefingAlert {
  segmentName: LocalizedText;
  level: "MODERATE" | "HIGH";
  /** True when a fresh dense-fog report is behind the HIGH level. */
  denseFogReported: boolean;
}

/** Start-of-route briefing: only MODERATE and HIGH segments, in route order. */
export function briefingText(routeNumber: number, alerts: readonly BriefingAlert[], lang: Language): string {
  if (alerts.length === 0) {
    return lang === "hi"
      ? `रूट ${routeNumber}: अभी रूट पर कोहरे की कोई चेतावनी नहीं है।`
      : `Route ${routeNumber}: no fog alert on the route right now.`;
  }
  if (lang === "hi") {
    const parts = alerts.map((alert) => {
      const where = `${alert.segmentName.hi} वाले हिस्से पर`;
      if (alert.level === "HIGH") {
        return alert.denseFogReported ? `${where} घना कोहरा है।` : `${where} कोहरे का खतरा ज़्यादा है।`;
      }
      return `${where} कोहरे का खतरा है।`;
    });
    return `रूट ${routeNumber}: ${parts.join(" ")} ${DRIVING_ADVICE.hi}`;
  }
  const parts = alerts.map((alert) => {
    const where = `on the ${alert.segmentName.en} stretch`;
    if (alert.level === "HIGH") {
      return alert.denseFogReported ? `dense fog ${where}.` : `high fog risk ${where}.`;
    }
    return `fog risk ${where}.`;
  });
  const sentences = parts.map((part, index) => (index === 0 ? part : capitalize(part)));
  return `Route ${routeNumber}: ${sentences.join(" ")} ${DRIVING_ADVICE.en}`;
}

export interface HighRiskCause {
  reportType: ReportType;
  ageMinutes: number;
}

/** A segment on the driver's route has just turned HIGH. */
export function highRiskText(segmentName: LocalizedText, cause: HighRiskCause | null, lang: Language): string {
  const reported = cause && (cause.reportType === "DENSE_FOG" || cause.reportType === "POOR_VISIBILITY") ? cause : null;
  if (lang === "hi") {
    const where = `${segmentName.hi} वाले हिस्से पर`;
    if (!reported) return `ध्यान दें: ${where} कोहरे का खतरा ज़्यादा है।`;
    const when = reported.ageMinutes <= 0 ? "अभी-अभी बताया गया" : `${reported.ageMinutes} मिनट पहले बताया गया`;
    return `ध्यान दें: ${where} ${REPORT_LABELS[reported.reportType].hi}, ${when}।`;
  }
  const where = `on the ${segmentName.en} stretch`;
  if (!reported) return `Attention: high fog risk ${where}.`;
  const when =
    reported.ageMinutes <= 0
      ? "just reported"
      : `reported ${reported.ageMinutes} ${reported.ageMinutes === 1 ? "minute" : "minutes"} ago`;
  return `Attention: ${REPORT_LABELS[reported.reportType].en.toLowerCase()} ${where}, ${when}.`;
}

/** The in-charge changed this bus's status; spoken to its driver. */
export function statusText(
  routeNumber: number,
  status: BusStatus,
  delayMinutes: number | null,
  lang: Language,
): string {
  if (lang === "hi") {
    switch (status) {
      case "DELAYED":
        return `रूट ${routeNumber} की बस ${delayMinutes ?? 0} मिनट देर से चलेगी। डिपो पर ही रुकें।`;
      case "CANCELLED":
        return `रूट ${routeNumber} की बस आज नहीं चलेगी। डिपो पर ही रुकें।`;
      case "ON_TIME":
        return `रूट ${routeNumber} की बस समय पर चलेगी।`;
    }
  }
  switch (status) {
    case "DELAYED":
      return `Route ${routeNumber}'s bus will leave ${delayMinutes ?? 0} minutes late. Wait at the depot.`;
    case "CANCELLED":
      return `Route ${routeNumber}'s bus will not run today. Stay at the depot.`;
    case "ON_TIME":
      return `Route ${routeNumber}'s bus will leave on time.`;
  }
}

/** The same decision, worded for parents on the status page. */
export function parentStatusText(
  schoolName: LocalizedText,
  busNumber: number,
  status: BusStatus,
  delayMinutes: number | null,
  reason: StatusReason,
  lang: Language,
): string {
  const fog = reason === "FOG";
  if (lang === "hi") {
    const because = fog ? "कोहरे के कारण " : "";
    switch (status) {
      case "DELAYED":
        return `${schoolName.hi}: बस ${busNumber} ${because}${delayMinutes ?? 0} मिनट देर से चलेगी।`;
      case "CANCELLED":
        return `${schoolName.hi}: बस ${busNumber} आज ${because}नहीं चलेगी।`;
      case "ON_TIME":
        return `${schoolName.hi}: बस ${busNumber} समय पर चलेगी।`;
    }
  }
  const because = fog ? " because of fog" : "";
  switch (status) {
    case "DELAYED":
      return `${schoolName.en}: Bus ${busNumber} will run ${delayMinutes ?? 0} minutes late${because}.`;
    case "CANCELLED":
      return `${schoolName.en}: Bus ${busNumber} will not run today${because}.`;
    case "ON_TIME":
      return `${schoolName.en}: Bus ${busNumber} will run on time.`;
  }
}

/** HIGH and status messages are played twice, five seconds apart; briefings once. */
export function playCount(kind: AnnouncementKind): 1 | 2 {
  return kind === "BRIEFING" ? 1 : 2;
}

export const REPEAT_GAP_SECONDS = 5;

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
