import {
  DEMO_ROUTES,
  DEMO_SCHOOL,
  DEMO_SEGMENTS,
  STATUS_LABELS,
  briefingText,
  clampToReplayWindow,
  clockView,
  defaultModeState,
  effectiveNow,
  highestRiskLevel,
  parentStatusText,
  statusText,
  type Announcement,
  type AppNotification,
  type BoardResponse,
  type BriefingAlert,
  type ClockView,
  type CreateReportRequest,
  type LatLon,
  type Mode,
  type ModeState,
  type ParentStatusResponse,
  type Report,
  type ReportResponse,
  type Route,
  type RouteDetailResponse,
  type RouteStatus,
  type RouteSummary,
  type SegmentRiskRecord,
  type SetModeRequest,
  type StatusResponse,
  type UpdateStatusRequest,
} from "@raahrakshak/shared";
import { notFound } from "../http/respond";
import { log } from "../log";
import type { SchoolData } from "../store/data-store";
import { loadClock, loadSchool, type ServiceContext } from "./context";
import { createAnnouncement, createNotification } from "./messages";

/** Two taps of the same button on the same stretch within this window count once. */
const DUPLICATE_WINDOW_MS = 60_000;

export function defaultStatus(routeId: string, mode: Mode): RouteStatus {
  return { routeId, status: "ON_TIME", delayMinutes: null, reasonCode: "OTHER", note: null, updatedAt: null, mode };
}

function findRoute(data: SchoolData, routeId: string): Route {
  const route = data.routes.find((candidate) => candidate.routeId === routeId);
  if (!route) throw notFound(`No route ${routeId}`);
  return route;
}

const roundLocation = (location: LatLon): LatLon => ({
  lat: Math.round(location.lat * 1000) / 1000,
  lon: Math.round(location.lon * 1000) / 1000,
});

export async function getBoard(ctx: ServiceContext): Promise<BoardResponse> {
  const { state, view } = await loadClock(ctx);
  const data = await loadSchool(ctx);
  const { risks, statuses } = await ctx.store.snapshot(state.mode, ctx.schoolId);
  return {
    clock: view,
    school: data.school,
    segments: data.segments,
    routes: data.routes.map((route) => ({
      ...route,
      status: statuses.find((status) => status.routeId === route.routeId) ?? defaultStatus(route.routeId, state.mode),
    })),
    risks,
  };
}

export async function listRoutes(ctx: ServiceContext): Promise<{ clock: ClockView; routes: RouteSummary[] }> {
  const board = await getBoard(ctx);
  const routes = board.routes.map((route) => {
    const risks = route.segmentIds.map((id) => board.risks.find((risk) => risk.segmentId === id));
    const evaluated = risks.flatMap((risk) => (risk ? [risk.evaluatedAt] : [])).sort();
    return {
      routeId: route.routeId,
      routeNumber: route.routeNumber,
      name: route.name,
      departureTime: route.departureTime,
      status: route.status,
      highestLevel: highestRiskLevel(risks.map((risk) => risk?.level ?? "UNKNOWN")),
      lastEvaluatedAt: evaluated.at(-1) ?? null,
    };
  });
  return { clock: board.clock, routes };
}

export async function getRouteDetail(ctx: ServiceContext, routeId: string): Promise<RouteDetailResponse> {
  const board = await getBoard(ctx);
  const route = board.routes.find((candidate) => candidate.routeId === routeId);
  if (!route) throw notFound(`No route ${routeId}`);
  return {
    clock: board.clock,
    route,
    segments: route.segmentIds.flatMap((id) => board.segments.filter((segment) => segment.segmentId === id)),
    risks: board.risks.filter((risk) => route.segmentIds.includes(risk.segmentId)),
  };
}

export async function submitReport(
  ctx: ServiceContext,
  routeId: string,
  request: CreateReportRequest,
  options: { simulated: boolean },
): Promise<ReportResponse> {
  const { state, now, realNow } = await loadClock(ctx);
  const mode = state.mode;
  const data = await loadSchool(ctx);
  const route = findRoute(data, routeId);
  if (!route.segmentIds.includes(request.segmentId)) {
    throw notFound(`${request.segmentId} is not on ${route.name.en}`);
  }

  const latest = await ctx.store.latestReport(mode, request.segmentId, now);
  if (
    latest &&
    latest.reportType === request.reportType &&
    latest.routeId === routeId &&
    latest.reporterRole === request.reporterRole &&
    Date.parse(realNow) - Date.parse(latest.receivedAt ?? latest.reportedAt) < DUPLICATE_WINDOW_MS
  ) {
    return {
      report: latest,
      risk: await ctx.store.risk(mode, ctx.schoolId, request.segmentId),
      duplicate: true,
      becameHigh: false,
    };
  }

  const report: Report = {
    reportId: ctx.newId(),
    segmentId: request.segmentId,
    routeId,
    reportType: request.reportType,
    reporterRole: request.reporterRole,
    reportedAt: now,
    receivedAt: realNow,
    mode,
    isSimulated: options.simulated || mode === "REPLAY",
    ...(request.note ? { note: request.note } : {}),
    ...(request.location ? { location: roundLocation(request.location) } : {}),
  };
  await ctx.store.putReport(report, realNow);
  log("info", "report_saved", { reportId: report.reportId, segmentId: report.segmentId, routeId, reportType: report.reportType, mode });

  const outcome = await ctx.evaluate({ mode, now, segmentIds: [report.segmentId], trigger: "report" });
  const result = outcome.results.find((candidate) => candidate.segmentId === report.segmentId);
  return {
    report,
    risk: result?.ok ? result.risk : null,
    duplicate: false,
    becameHigh: result?.ok ? result.becameHigh : false,
  };
}

export async function setStatus(ctx: ServiceContext, routeId: string, request: UpdateStatusRequest): Promise<StatusResponse> {
  const { state, now } = await loadClock(ctx);
  const mode = state.mode;
  const data = await loadSchool(ctx);
  const route = findRoute(data, routeId);
  const { statuses } = await ctx.store.snapshot(mode, ctx.schoolId);
  const previous = statuses.find((status) => status.routeId === routeId) ?? defaultStatus(routeId, mode);

  const next: RouteStatus = {
    routeId,
    status: request.status,
    delayMinutes: request.status === "DELAYED" ? (request.delayMinutes ?? null) : null,
    reasonCode: request.reasonCode,
    note: request.note ?? null,
    updatedAt: now,
    mode,
  };
  const changed =
    previous.status !== next.status || previous.delayMinutes !== next.delayMinutes || previous.reasonCode !== next.reasonCode;
  if (!changed) {
    if (previous.note !== next.note) await ctx.store.putStatus(ctx.schoolId, { ...previous, note: next.note });
    return { status: { ...previous, note: next.note }, changed: false, notification: null, announcement: null };
  }
  await ctx.store.putStatus(ctx.schoolId, next);

  const busNumber = route.routeNumber;
  const parentText = {
    hi: parentStatusText(data.school.name, busNumber, next.status, next.delayMinutes, next.reasonCode, "hi"),
    en: parentStatusText(data.school.name, busNumber, next.status, next.delayMinutes, next.reasonCode, "en"),
  };
  const label = STATUS_LABELS[next.status].en;
  const minutes = next.delayMinutes ? ` ${next.delayMinutes} min` : "";
  const notification: AppNotification = await createNotification(
    ctx,
    {
      mode,
      type: "STATUS_CHANGE",
      clockTime: now,
      routeIds: [routeId],
      segmentId: null,
      title: `Bus ${busNumber}: ${label}${minutes}`,
      message: next.note ? `${parentText.en} Note: ${next.note}` : parentText.en,
    },
    { audience: "all", subject: `RaahRakshak: Bus ${busNumber} ${label.toLowerCase()}${minutes}`, lines: [parentText.en, parentText.hi] },
  );
  const announcement = await createAnnouncement(ctx, {
    mode,
    routeId,
    kind: "STATUS",
    clockTime: now,
    segmentId: null,
    text: {
      hi: statusText(busNumber, next.status, next.delayMinutes, "hi"),
      en: statusText(busNumber, next.status, next.delayMinutes, "en"),
    },
  });
  return { status: next, changed: true, notification, announcement };
}

/** Start of route: re-scores the route, then queues the briefing naming its MODERATE and HIGH stretches in order. */
export async function startBriefing(ctx: ServiceContext, routeId: string): Promise<{ clock: ClockView; announcement: Announcement }> {
  const { state, view, now } = await loadClock(ctx);
  const data = await loadSchool(ctx);
  const route = findRoute(data, routeId);
  const outcome = await ctx.evaluate({ mode: state.mode, now, segmentIds: route.segmentIds, trigger: "briefing" });
  const fresh = new Map(outcome.results.flatMap((result) => (result.ok ? [[result.segmentId, result.risk] as const] : [])));
  const { risks: saved } = await ctx.store.snapshot(state.mode, ctx.schoolId);

  const alerts: BriefingAlert[] = route.segmentIds.flatMap((segmentId) => {
    const risk: SegmentRiskRecord | undefined = fresh.get(segmentId) ?? saved.find((candidate) => candidate.segmentId === segmentId);
    const segment = data.segments.find((candidate) => candidate.segmentId === segmentId);
    if (!risk || !segment || (risk.level !== "HIGH" && risk.level !== "MODERATE")) return [];
    const denseFogReported = risk.contributions.some(
      (part) => part.kind === "REPORT" && part.reportType === "DENSE_FOG" && part.points > 0,
    );
    return [{ segmentName: segment.name, level: risk.level, denseFogReported }];
  });

  const announcement = await createAnnouncement(ctx, {
    mode: state.mode,
    routeId,
    kind: "BRIEFING",
    clockTime: now,
    segmentId: null,
    text: {
      hi: briefingText(route.routeNumber, alerts, "hi"),
      en: briefingText(route.routeNumber, alerts, "en"),
    },
  });
  return { clock: view, announcement };
}

export async function listAnnouncements(
  ctx: ServiceContext,
  routeId: string,
  cursor: string | null,
  limit: number,
): Promise<{ clock: ClockView; announcements: Announcement[] }> {
  const { state, view } = await loadClock(ctx);
  findRoute(await loadSchool(ctx), routeId);
  return { clock: view, announcements: await ctx.store.announcements(state.mode, routeId, cursor, limit) };
}

export async function getParentStatus(ctx: ServiceContext, busNumber: number): Promise<ParentStatusResponse> {
  const { state, view } = await loadClock(ctx);
  const data = await loadSchool(ctx);
  const route = data.routes.find((candidate) => candidate.routeNumber === busNumber);
  if (!route) throw notFound(`No bus ${busNumber}`);
  const { statuses } = await ctx.store.snapshot(state.mode, ctx.schoolId);
  const status = statuses.find((candidate) => candidate.routeId === route.routeId) ?? defaultStatus(route.routeId, state.mode);
  const message = {
    hi: parentStatusText(data.school.name, busNumber, status.status, status.delayMinutes, status.reasonCode, "hi"),
    en: parentStatusText(data.school.name, busNumber, status.status, status.delayMinutes, status.reasonCode, "en"),
  };
  return {
    clock: view,
    schoolName: data.school.name,
    busNumber,
    routeName: route.name,
    status,
    message,
    isDemo: data.school.isDemo,
  };
}

export async function listNotifications(
  ctx: ServiceContext,
  limit: number,
): Promise<{ clock: ClockView; notifications: AppNotification[] }> {
  const { state, view } = await loadClock(ctx);
  return { clock: view, notifications: await ctx.store.notifications(state.mode, ctx.schoolId, limit) };
}

export async function getMode(ctx: ServiceContext): Promise<{ clock: ClockView }> {
  return { clock: (await loadClock(ctx)).view };
}

/** Switches live/replay or moves the replay clock, then re-scores everything at the new time. */
export async function changeMode(ctx: ServiceContext, request: SetModeRequest): Promise<{ clock: ClockView; evaluated: number }> {
  const realNow = ctx.realNow();
  const current = (await ctx.store.modeState()) ?? defaultModeState(realNow);
  let next: ModeState;
  if (request.mode === "LIVE") {
    next = { ...current, mode: "LIVE", updatedAt: realNow };
  } else {
    const replayPosition = current.mode === "REPLAY" ? effectiveNow(current, realNow) : clampToReplayWindow(current.replayTime);
    next = {
      mode: "REPLAY",
      replayTime: clampToReplayWindow(request.replayTime ?? replayPosition),
      running: request.running ?? (current.mode === "REPLAY" && current.running),
      anchorRealTime: realNow,
      updatedAt: realNow,
    };
  }
  await ctx.store.putModeState(next);
  const view = clockView(next, realNow);
  const outcome = await ctx.evaluate({ mode: next.mode, now: view.now, trigger: "mode_change" });
  log("info", "mode_changed", { mode: next.mode, now: view.now, running: view.running });
  return { clock: view, evaluated: outcome.results.filter((result) => result.ok).length };
}

/** Clears every replay report, risk, status and message and puts the clock back to 05:30 IST, paused. */
export async function resetReplay(ctx: ServiceContext): Promise<{ clock: ClockView; cleared: number }> {
  const data = await loadSchool(ctx);
  const cleared = await ctx.store.clearMode(
    "REPLAY",
    ctx.schoolId,
    data.segments.map((segment) => segment.segmentId),
    data.routes.map((route) => route.routeId),
  );
  const realNow = ctx.realNow();
  const state = defaultModeState(realNow);
  await ctx.store.putModeState(state);
  const view = clockView(state, realNow);
  await ctx.evaluate({ mode: "REPLAY", now: view.now, trigger: "reset" });
  log("info", "replay_reset", { cleared });
  return { clock: view, cleared };
}

/** Loads Winter Demo School into the table and starts a clean replay. */
export async function seedDemo(ctx: ServiceContext): Promise<{ clock: ClockView; segments: number; routes: number; cleared: number }> {
  await ctx.store.putSchoolData({ school: DEMO_SCHOOL, segments: DEMO_SEGMENTS, routes: DEMO_ROUTES });
  const { clock, cleared } = await resetReplay(ctx);
  return { clock, segments: DEMO_SEGMENTS.length, routes: DEMO_ROUTES.length, cleared };
}
