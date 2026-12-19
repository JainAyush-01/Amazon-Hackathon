import {
  formatIstDateTime,
  playCount,
  type AnnouncementKind,
  type Announcement,
  type AppNotification,
  type LocalizedText,
  type Mode,
  type NotificationType,
} from "@raahrakshak/shared";
import { log } from "../log";
import type { ServiceContext } from "./context";
import type { EmailMessage } from "./notifier";

export interface NewNotification {
  mode: Mode;
  type: NotificationType;
  clockTime: string;
  routeIds: string[];
  segmentId: string | null;
  title: string;
  message: string;
}

export interface EmailSpec {
  audience: EmailMessage["audience"];
  subject: string;
  lines: string[];
}

/** Saves a notification for the in-charge's notification centre and emails it through SNS. */
export async function createNotification(
  ctx: ServiceContext,
  notification: NewNotification,
  email: EmailSpec,
): Promise<AppNotification> {
  const createdAt = ctx.realNow();
  const body = [
    ...email.lines,
    "",
    `Time: ${formatIstDateTime(notification.clockTime)} IST`,
    notification.mode === "REPLAY"
      ? "This is the replay of Dec 18, 2026 at Lucknow; attendant reports in it are simulated (demo data)."
      : "Live data.",
    "RaahRakshak supports the transport in-charge's decision. It never says a road is safe.",
  ].join("\n");
  const emailStatus = await ctx.notifier.send({ subject: email.subject, body, audience: email.audience }, createdAt);
  const saved: AppNotification = { notificationId: ctx.newId(), createdAt, emailStatus, ...notification };
  await ctx.store.putNotification(ctx.schoolId, saved);
  log("info", "notification_created", { type: saved.type, mode: saved.mode, routeIds: saved.routeIds, emailStatus });
  return saved;
}

export interface NewAnnouncement {
  mode: Mode;
  routeId: string;
  kind: AnnouncementKind;
  clockTime: string;
  segmentId: string | null;
  text: LocalizedText;
}

/** Queues a spoken message for one route's driver phone. */
export async function createAnnouncement(ctx: ServiceContext, announcement: NewAnnouncement): Promise<Announcement> {
  const createdAt = ctx.realNow();
  const announcementId = ctx.newId();
  const saved: Announcement = {
    announcementId,
    createdAt,
    cursor: `${createdAt}#${announcementId}`,
    playCount: playCount(announcement.kind),
    ...announcement,
  };
  await ctx.store.putAnnouncement(saved);
  return saved;
}
