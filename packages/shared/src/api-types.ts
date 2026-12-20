import type { RiskResult } from "./risk-engine";
import type { Language, LatLon, LocalizedText, Mode, Report, RiskLevel, Route, RouteStatus, School, Segment } from "./types";
import type { AnnouncementKind } from "./voice";

/** Demo mode and the replay clock, stored once for the whole deployment. */
export interface ModeState {
  mode: Mode;
  /** Replay clock reading at `anchorRealTime`. */
  replayTime: string;
  /** When true the replay clock moves with real time from the anchor; otherwise it stays at `replayTime`. */
  running: boolean;
  anchorRealTime: string;
  updatedAt: string;
}

export interface ClockView {
  mode: Mode;
  /** The time every rule uses: real time in LIVE mode, the replay clock in REPLAY mode. */
  now: string;
  running: boolean;
  replayWindow: { start: string; end: string } | null;
}

export interface SegmentRiskRecord extends RiskResult {
  segmentId: string;
  mode: Mode;
  /** Centre of the forecast grid cell used, when a forecast was available. */
  forecastGrid: LatLon | null;
}

export type NotificationType = "HIGH_RISK" | "STATUS_CHANGE";
export type EmailStatus = "PUBLISHED" | "NOT_CONFIGURED" | "DAILY_CAP_REACHED" | "FAILED";

export interface AppNotification {
  notificationId: string;
  mode: Mode;
  type: NotificationType;
  /** Clock time of the event (the replay clock in REPLAY mode). */
  clockTime: string;
  /** Real time it was created; orders the list. */
  createdAt: string;
  routeIds: string[];
  segmentId: string | null;
  title: string;
  message: string;
  /** Whether the email was handed to Amazon SNS; delivery itself is not confirmed. */
  emailStatus: EmailStatus;
}

export interface Announcement {
  announcementId: string;
  mode: Mode;
  routeId: string;
  kind: AnnouncementKind;
  clockTime: string;
  createdAt: string;
  /** Pass back as `after` to fetch only newer announcements. */
  cursor: string;
  text: LocalizedText;
  playCount: 1 | 2;
  segmentId: string | null;
}

export type RouteWithStatus = Route & { status: RouteStatus };

export interface BoardResponse {
  clock: ClockView;
  school: School;
  segments: Segment[];
  routes: RouteWithStatus[];
  risks: SegmentRiskRecord[];
}

export interface RouteSummary {
  routeId: string;
  routeNumber: number;
  name: LocalizedText;
  departureTime: string;
  status: RouteStatus;
  highestLevel: RiskLevel;
  lastEvaluatedAt: string | null;
}

export interface RouteDetailResponse {
  clock: ClockView;
  route: RouteWithStatus;
  segments: Segment[];
  risks: SegmentRiskRecord[];
}

export type SegmentEvaluation =
  | { segmentId: string; ok: true; risk: SegmentRiskRecord; becameHigh: boolean }
  | { segmentId: string; ok: false; error: string };

export interface EvaluateResponse {
  clock: ClockView;
  results: SegmentEvaluation[];
}

export interface ReportResponse {
  report: Report;
  risk: SegmentRiskRecord | null;
  /** True when an identical tap within the last minute was found and reused. */
  duplicate: boolean;
  becameHigh: boolean;
}

export interface StatusResponse {
  status: RouteStatus;
  changed: boolean;
  notification: AppNotification | null;
  announcement: Announcement | null;
}

export interface ParentStatusResponse {
  clock: ClockView;
  schoolName: LocalizedText;
  busNumber: number;
  routeName: LocalizedText;
  status: RouteStatus;
  message: LocalizedText;
  isDemo: boolean;
}

/** A spoken message: a short-lived link to the clip Amazon Polly made for it. */
export interface AudioClipResponse {
  url: string;
  expiresAt: string;
  language: Language;
  /** True when the clip was already stored; false when Polly made it for this request. */
  cached: boolean;
}

export interface ApiErrorBody {
  error: { code: string; message: string };
}
