import { z } from "zod";
import { BUS_STATUSES, LANGUAGES, MODES, REPORT_TYPES, REPORTER_ROLES, STATUS_REASONS } from "./types";

export const routeIdSchema = z.string().regex(/^route-[a-z0-9-]{1,40}$/, "Unknown route ID format");
export const segmentIdSchema = z.string().regex(/^seg-[a-z0-9-]{1,40}$/, "Unknown segment ID format");
export const announcementIdSchema = z.string().regex(/^[0-9a-f-]{36}$/, "Unknown announcement ID format");
export const languageSchema = z.enum(LANGUAGES, { error: "lang must be hi or en" });

export const latLonSchema = z.strictObject({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

/** Attendant one-tap report. The server stamps the time; a client timestamp is never accepted. */
export const createReportSchema = z.strictObject({
  segmentId: segmentIdSchema,
  reportType: z.enum(REPORT_TYPES),
  reporterRole: z.enum(REPORTER_ROLES).default("ATTENDANT"),
  note: z.string().trim().max(200).optional(),
  location: latLonSchema.optional(),
});

export const MIN_DELAY_MINUTES = 5;
export const MAX_DELAY_MINUTES = 180;

export const updateStatusSchema = z
  .strictObject({
    status: z.enum(BUS_STATUSES),
    delayMinutes: z.number().int().min(MIN_DELAY_MINUTES).max(MAX_DELAY_MINUTES).optional(),
    reasonCode: z.enum(STATUS_REASONS).default("FOG"),
    note: z.string().trim().max(200).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.status === "DELAYED" && value.delayMinutes === undefined) {
      ctx.addIssue({ code: "custom", path: ["delayMinutes"], message: "delayMinutes is required when the bus is delayed" });
    }
    if (value.status !== "DELAYED" && value.delayMinutes !== undefined) {
      ctx.addIssue({ code: "custom", path: ["delayMinutes"], message: "delayMinutes is only allowed when the bus is delayed" });
    }
  });

export const evaluateSchema = z.strictObject({
  segmentIds: z.array(segmentIdSchema).min(1).max(20).optional(),
});

/** Demo control: switch between live data and the Dec 18 replay, jump the replay clock, or let it run. */
export const setModeSchema = z.strictObject({
  mode: z.enum(MODES),
  replayTime: z.iso.datetime().optional(),
  running: z.boolean().optional(),
});

/** Demo control: a labelled, simulated report through the normal report path. */
export const simulateReportSchema = z.strictObject({
  routeId: routeIdSchema.default("route-1"),
  segmentId: segmentIdSchema.default("seg-canal-bridge"),
  reportType: z.enum(REPORT_TYPES).default("DENSE_FOG"),
});

export const busNumberSchema = z.coerce.number().int().min(1).max(999);

export type CreateReportRequest = z.infer<typeof createReportSchema>;
export type UpdateStatusRequest = z.infer<typeof updateStatusSchema>;
export type EvaluateRequest = z.infer<typeof evaluateSchema>;
export type SetModeRequest = z.infer<typeof setModeSchema>;
export type SimulateReportRequest = z.infer<typeof simulateReportSchema>;

/** Request bodies as a client sends them, before server-side defaults are applied. */
export type CreateReportInput = z.input<typeof createReportSchema>;
export type UpdateStatusInput = z.input<typeof updateStatusSchema>;
export type SetModeInput = z.input<typeof setModeSchema>;
