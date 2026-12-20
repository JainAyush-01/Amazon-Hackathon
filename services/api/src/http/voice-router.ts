import { announcementIdSchema, busNumberSchema, languageSchema, routeIdSchema } from "@raahrakshak/shared";
import type { VoiceRouteKey } from "../routes";
import type { ServiceContext } from "../services/context";
import { announcementAudio, parentAudio, type VoiceClips } from "../services/voice";
import { errorResponse, json, pathParam, queryParam, type ApiEvent, type ApiResult } from "./respond";

export async function handleVoiceRequest(event: ApiEvent, ctx: ServiceContext, voice: VoiceClips): Promise<ApiResult> {
  try {
    const lang = queryParam(event, "lang");
    const language = lang === null ? undefined : languageSchema.parse(lang);
    switch (event.routeKey as VoiceRouteKey) {
      case "GET /routes/{routeId}/announcements/{announcementId}/audio":
        return json(
          200,
          await announcementAudio(
            ctx,
            voice,
            routeIdSchema.parse(pathParam(event, "routeId")),
            announcementIdSchema.parse(pathParam(event, "announcementId")),
            language,
          ),
        );
      case "GET /parent/{busNumber}/audio":
        return json(200, await parentAudio(ctx, voice, busNumberSchema.parse(pathParam(event, "busNumber")), language ?? "hi"));
      default:
        return json(404, { error: { code: "NOT_FOUND", message: "No such endpoint" } });
    }
  } catch (error) {
    return errorResponse(error);
  }
}
