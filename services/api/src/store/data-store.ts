import type {
  Announcement,
  AppNotification,
  Mode,
  ModeState,
  Report,
  Route,
  RouteStatus,
  School,
  Segment,
  SegmentRiskRecord,
} from "@raahrakshak/shared";
import type { Item, ItemKey, TableDriver } from "./driver";

/**
 * Single-table layout.
 *   SCHOOL#{id}                       META | SEGMENT#{id} | ROUTE#{id}         static, seeded
 *   CONFIG                            MODE                                     demo mode and replay clock
 *   {mode}#SCHOOL#{id}                RISK#{segmentId} | STATUS#{routeId}      current state, one query for the board
 *   {mode}#SEGMENT#{id}               REPORT#{reportedAt}#{realTime}#{id}      reports per stretch, shared by routes
 *   {mode}#SCHOOL#{id}#NOTIFICATIONS  {realTime}#{id}
 *   {mode}#ROUTE#{id}#ANNOUNCEMENTS   {realTime}#{id}                          driver messages, polled by cursor
 *   CACHE                             FORECAST#{segmentId} | METAR#{icao}
 *   USAGE                             EMAIL#{day}                              daily caps
 */

export interface SchoolData {
  school: School;
  segments: Segment[];
  routes: Route[];
}

const LIVE_RETENTION_DAYS = 30;
const DAY_SECONDS = 86_400;

const modePartition = (mode: Mode, schoolId: string) => `${mode}#SCHOOL#${schoolId}`;
const reportPartition = (mode: Mode, segmentId: string) => `${mode}#SEGMENT#${segmentId}`;
const notificationPartition = (mode: Mode, schoolId: string) => `${mode}#SCHOOL#${schoolId}#NOTIFICATIONS`;
const announcementPartition = (mode: Mode, routeId: string) => `${mode}#ROUTE#${routeId}#ANNOUNCEMENTS`;

function strip<T>(item: Item): T {
  const { PK: _pk, SK: _sk, expiresAt: _expiresAt, ...rest } = item;
  return rest as T;
}

function epochSeconds(iso: string, plusDays: number): number {
  return Math.floor(Date.parse(iso) / 1000) + plusDays * DAY_SECONDS;
}

/** Live data expires on its own after a month (DynamoDB TTL, free); replay data is cleared by a reset. */
function retention(mode: Mode, realNow: string): { expiresAt?: number } {
  return mode === "LIVE" ? { expiresAt: epochSeconds(realNow, LIVE_RETENTION_DAYS) } : {};
}

export class DataStore {
  constructor(private readonly db: TableDriver) {}

  async schoolData(schoolId: string): Promise<SchoolData | null> {
    const items = await this.db.query(`SCHOOL#${schoolId}`);
    const school = items.find((item) => item.SK === "META");
    if (!school) return null;
    return {
      school: strip<School>(school),
      segments: items.filter((item) => item.SK.startsWith("SEGMENT#")).map((item) => strip<Segment>(item)),
      routes: items
        .filter((item) => item.SK.startsWith("ROUTE#"))
        .map((item) => strip<Route>(item))
        .sort((a, b) => a.routeNumber - b.routeNumber),
    };
  }

  async putSchoolData({ school, segments, routes }: SchoolData): Promise<void> {
    const pk = `SCHOOL#${school.schoolId}`;
    await this.db.put({ PK: pk, SK: "META", ...school });
    for (const segment of segments) await this.db.put({ PK: pk, SK: `SEGMENT#${segment.segmentId}`, ...segment });
    for (const route of routes) await this.db.put({ PK: pk, SK: `ROUTE#${route.routeId}`, ...route });
  }

  async modeState(): Promise<ModeState | null> {
    const item = await this.db.get("CONFIG", "MODE");
    return item ? strip<ModeState>(item) : null;
  }

  async putModeState(state: ModeState): Promise<void> {
    await this.db.put({ PK: "CONFIG", SK: "MODE", ...state });
  }

  async putReport(report: Report, realNow: string): Promise<void> {
    await this.db.put({
      PK: reportPartition(report.mode, report.segmentId),
      SK: `REPORT#${report.reportedAt}#${realNow}#${report.reportId}`,
      ...report,
      ...retention(report.mode, realNow),
    });
  }

  /** The newest report on the stretch at or before `atOrBefore`; ties on the replay clock go to the later tap. */
  async latestReport(mode: Mode, segmentId: string, atOrBefore: string): Promise<Report | null> {
    const [item] = await this.db.query(reportPartition(mode, segmentId), {
      between: ["REPORT#", `REPORT#${atOrBefore}#~`],
      descending: true,
      limit: 1,
    });
    return item ? strip<Report>(item) : null;
  }

  async snapshot(mode: Mode, schoolId: string): Promise<{ risks: SegmentRiskRecord[]; statuses: RouteStatus[] }> {
    const items = await this.db.query(modePartition(mode, schoolId));
    return {
      risks: items.filter((item) => item.SK.startsWith("RISK#")).map((item) => strip<SegmentRiskRecord>(item)),
      statuses: items.filter((item) => item.SK.startsWith("STATUS#")).map((item) => strip<RouteStatus>(item)),
    };
  }

  async risk(mode: Mode, schoolId: string, segmentId: string): Promise<SegmentRiskRecord | null> {
    const item = await this.db.get(modePartition(mode, schoolId), `RISK#${segmentId}`);
    return item ? strip<SegmentRiskRecord>(item) : null;
  }

  async putRisk(schoolId: string, record: SegmentRiskRecord): Promise<void> {
    await this.db.put({ PK: modePartition(record.mode, schoolId), SK: `RISK#${record.segmentId}`, ...record });
  }

  async putStatus(schoolId: string, status: RouteStatus): Promise<void> {
    await this.db.put({ PK: modePartition(status.mode, schoolId), SK: `STATUS#${status.routeId}`, ...status });
  }

  async putNotification(schoolId: string, notification: AppNotification): Promise<void> {
    await this.db.put({
      PK: notificationPartition(notification.mode, schoolId),
      SK: `${notification.createdAt}#${notification.notificationId}`,
      ...notification,
      ...retention(notification.mode, notification.createdAt),
    });
  }

  async notifications(mode: Mode, schoolId: string, limit: number): Promise<AppNotification[]> {
    const items = await this.db.query(notificationPartition(mode, schoolId), { descending: true, limit });
    return items.map((item) => strip<AppNotification>(item));
  }

  async putAnnouncement(announcement: Announcement): Promise<void> {
    await this.db.put({
      PK: announcementPartition(announcement.mode, announcement.routeId),
      SK: announcement.cursor,
      ...announcement,
      ...retention(announcement.mode, announcement.createdAt),
    });
  }

  /** Announcements after `cursor`, oldest first; without a cursor, the latest `limit` of them. */
  async announcements(mode: Mode, routeId: string, cursor: string | null, limit: number): Promise<Announcement[]> {
    const pk = announcementPartition(mode, routeId);
    const items = cursor
      ? await this.db.query(pk, { after: cursor, limit })
      : (await this.db.query(pk, { descending: true, limit })).reverse();
    return items.map((item) => strip<Announcement>(item));
  }

  /** One announcement by ID, looked for among the route's latest 200. */
  async findAnnouncement(mode: Mode, routeId: string, announcementId: string): Promise<Announcement | null> {
    const items = await this.db.query(announcementPartition(mode, routeId), { descending: true, limit: 200 });
    const item = items.find((candidate) => candidate.announcementId === announcementId);
    return item ? strip<Announcement>(item) : null;
  }

  async cached<T>(name: string): Promise<{ value: T; storedAt: string } | null> {
    const item = await this.db.get("CACHE", name);
    return item ? { value: item.value as T, storedAt: String(item.storedAt) } : null;
  }

  async putCached(name: string, value: unknown, storedAt: string): Promise<void> {
    await this.db.put({ PK: "CACHE", SK: name, value, storedAt, expiresAt: epochSeconds(storedAt, 1) });
  }

  /** Uses `amount` of a daily allowance (emails, voice characters); false once the cap would be passed. */
  async useDailyAllowance(name: string, realNow: string, cap: number, amount = 1): Promise<boolean> {
    const day = realNow.slice(0, 10);
    return (await this.db.increment("USAGE", `${name}#${day}`, amount, cap, epochSeconds(realNow, 3))) !== null;
  }

  /** Deletes every report, risk, status, notification and announcement for one mode. */
  async clearMode(mode: Mode, schoolId: string, segmentIds: string[], routeIds: string[]): Promise<number> {
    const partitions = [
      modePartition(mode, schoolId),
      notificationPartition(mode, schoolId),
      ...segmentIds.map((id) => reportPartition(mode, id)),
      ...routeIds.map((id) => announcementPartition(mode, id)),
    ];
    const keys: ItemKey[] = [];
    for (const pk of partitions) {
      for (const item of await this.db.query(pk)) keys.push({ PK: item.PK, SK: item.SK });
    }
    await this.db.deleteMany(keys);
    return keys.length;
  }
}
