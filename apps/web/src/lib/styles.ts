import type { BusStatus, EmailStatus, RiskLevel } from "@raahrakshak/shared";
import { CircleCheck, CircleHelp, OctagonAlert, TriangleAlert, type LucideIcon } from "lucide-react";

export interface LevelStyle {
  label: string;
  icon: LucideIcon;
  /** Badge colours (Tailwind classes). */
  badge: string;
  /** Map line colour. */
  line: string;
  /** Dashed map line, so UNKNOWN never reads as a colour alone. */
  dash?: string;
}

export const LEVEL_STYLE: Record<RiskLevel, LevelStyle> = {
  LOW: { label: "Low", icon: CircleCheck, badge: "bg-low-soft text-low ring-low/25", line: "#2b8a57" },
  MODERATE: { label: "Moderate", icon: TriangleAlert, badge: "bg-moderate-soft text-moderate ring-moderate/25", line: "#d48806" },
  HIGH: { label: "High", icon: OctagonAlert, badge: "bg-high-soft text-high ring-high/25", line: "#d4321c" },
  UNKNOWN: {
    label: "Unknown",
    icon: CircleHelp,
    badge: "bg-unknown-soft text-unknown ring-unknown/25",
    line: "#7b8594",
    dash: "6 8",
  },
};

export const STATUS_STYLE: Record<BusStatus, { label: string; badge: string }> = {
  ON_TIME: { label: "On time", badge: "bg-low-soft text-low ring-low/25" },
  DELAYED: { label: "Delayed", badge: "bg-moderate-soft text-moderate ring-moderate/25" },
  CANCELLED: { label: "Cancelled", badge: "bg-high-soft text-high ring-high/25" },
};

export const EMAIL_STATUS_TEXT: Record<EmailStatus, string> = {
  PUBLISHED: "Email handed to Amazon SNS",
  NOT_CONFIGURED: "Email is not set up on this server",
  DAILY_CAP_REACHED: "Daily email limit reached; not emailed",
  FAILED: "Email could not be sent",
};
