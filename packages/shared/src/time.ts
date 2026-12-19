const MINUTE_MS = 60_000;

export const SCHOOL_TIME_ZONE = "Asia/Kolkata";

export function isIsoTime(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

/** Whole minutes from `fromIso` to `nowIso`, rounded down; negative when `fromIso` is later. */
export function ageMinutes(fromIso: string, nowIso: string): number {
  return Math.floor((Date.parse(nowIso) - Date.parse(fromIso)) / MINUTE_MS);
}

export function addMinutes(iso: string, minutes: number): string {
  return new Date(Date.parse(iso) + minutes * MINUTE_MS).toISOString();
}

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: SCHOOL_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: SCHOOL_TIME_ZONE,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "05:30" in IST. */
export function formatIstTime(iso: string): string {
  return timeFormat.format(new Date(iso));
}

/** "18 Dec, 05:30" in IST. */
export function formatIstDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso));
}

export function formatAge(minutes: number): string {
  if (minutes <= 0) return "just now";
  if (minutes === 1) return "1 min ago";
  if (minutes < 120) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h ago` : `${hours} h ${rest} min ago`;
}
