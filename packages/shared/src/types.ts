export const RISK_LEVELS = ["LOW", "MODERATE", "HIGH", "UNKNOWN"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const REPORT_TYPES = ["DENSE_FOG", "POOR_VISIBILITY", "LIGHT_FOG", "CLEAR"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORTER_ROLES = ["ATTENDANT", "DRIVER"] as const;
export type ReporterRole = (typeof REPORTER_ROLES)[number];

export const BUS_STATUSES = ["ON_TIME", "DELAYED", "CANCELLED"] as const;
export type BusStatus = (typeof BUS_STATUSES)[number];

export const STATUS_REASONS = ["FOG", "OTHER"] as const;
export type StatusReason = (typeof STATUS_REASONS)[number];

export const MODES = ["LIVE", "REPLAY"] as const;
export type Mode = (typeof MODES)[number];

export const LANGUAGES = ["hi", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

export interface LatLon {
  lat: number;
  lon: number;
}

export interface LocalizedText {
  en: string;
  hi: string;
}

export interface School {
  schoolId: string;
  name: LocalizedText;
  city: LocalizedText;
  location: LatLon;
  isDemo: boolean;
}

/** A stretch of road owned by the school; several routes can share it. */
export interface Segment {
  segmentId: string;
  schoolId: string;
  name: LocalizedText;
  path: LatLon[];
  midpoint: LatLon;
  lengthMeters: number;
  isDemo: boolean;
}

export interface Route {
  routeId: string;
  schoolId: string;
  /** Route n is driven by bus n; parents look the bus up by this number. */
  routeNumber: number;
  name: LocalizedText;
  /** Scheduled departure from the depot, HH:mm in IST. */
  departureTime: string;
  depot: LatLon;
  /** Segment IDs in driving order. */
  segmentIds: string[];
  driverLanguage: Language;
  isDemo: boolean;
}

export interface Report {
  reportId: string;
  segmentId: string;
  routeId: string;
  reportType: ReportType;
  reporterRole: ReporterRole;
  /** Set by the server (replay clock in replay mode), never by the client. */
  reportedAt: string;
  /** Real server time when the report arrived. */
  receivedAt?: string;
  note?: string;
  location?: LatLon;
  mode: Mode;
  isSimulated: boolean;
}

export interface ForecastPoint {
  validTime: string;
  visibilityMeters: number | null;
  relativeHumidity: number | null;
}

export interface ForecastSnapshot {
  model: "ecmwf_ifs";
  gridLocation: LatLon;
  modelRunTime: string | null;
  fetchedAt: string;
  points: ForecastPoint[];
}

export interface AirportReading {
  icao: string;
  observedAt: string;
  visibilityMeters: number;
  raw: string;
}

export interface RouteStatus {
  routeId: string;
  status: BusStatus;
  delayMinutes: number | null;
  reasonCode: StatusReason;
  note: string | null;
  /** Clock time of the last change; null while the bus is still on its normal schedule. */
  updatedAt: string | null;
  mode: Mode;
}
