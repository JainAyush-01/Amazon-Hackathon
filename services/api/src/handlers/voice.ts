import { PollyClient } from "@aws-sdk/client-polly";
import { S3Client } from "@aws-sdk/client-s3";
import { createAwsContext } from "../aws-context";
import { loadConfig } from "../config";
import type { ApiEvent, ApiResult } from "../http/respond";
import { handleVoiceRequest } from "../http/voice-router";
import type { ServiceContext } from "../services/context";
import { PollyVoiceClips, UnavailableVoiceClips, type VoiceClips } from "../services/voice";

let ready: { ctx: ServiceContext; voice: VoiceClips } | undefined;

/** Lambda: voice announcements. Speaks fixed-template messages with Amazon Polly and returns short-lived S3 links. */
export async function handler(event: ApiEvent): Promise<ApiResult> {
  if (!ready) {
    const config = loadConfig();
    const ctx = createAwsContext(config, "voice");
    const voice = config.clipsBucket
      ? new PollyVoiceClips(new PollyClient({}), new S3Client({}), config.clipsBucket, ctx.store, config.voiceDailyCharCap)
      : new UnavailableVoiceClips();
    ready = { ctx, voice };
  }
  return handleVoiceRequest(event, ready.ctx, ready.voice);
}
