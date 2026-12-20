import { createHash } from "node:crypto";
import { SynthesizeSpeechCommand, type PollyClient } from "@aws-sdk/client-polly";
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, type S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { AudioClipResponse, Language } from "@raahrakshak/shared";
import { HttpError, notFound } from "../http/respond";
import { log } from "../log";
import type { DataStore } from "../store/data-store";
import { loadClock, loadSchool, type ServiceContext } from "./context";
import { getParentStatus } from "./operations";

export const VOICE_ID = "Kajal";
/** How long a clip link works; long enough for the repeat five seconds later. */
export const CLIP_LINK_SECONDS = 600;

const POLLY_LANGUAGE: Record<Language, "hi-IN" | "en-IN"> = { hi: "hi-IN", en: "en-IN" };

export interface VoiceClips {
  clip(text: string, language: Language, realNow: string): Promise<AudioClipResponse>;
}

/** One stored clip per voice, language and exact wording. */
export function clipKey(text: string, language: Language): string {
  const hash = createHash("sha256").update(`${VOICE_ID}|neural|${language}|${text}`).digest("hex");
  return `clips/${language}/${hash}.mp3`;
}

/** Amazon Polly (Kajal, neural) with each clip made once and kept in a private S3 bucket. */
export class PollyVoiceClips implements VoiceClips {
  constructor(
    private readonly polly: PollyClient,
    private readonly s3: S3Client,
    private readonly bucket: string,
    private readonly store: DataStore,
    private readonly dailyCharCap: number,
  ) {}

  async clip(text: string, language: Language, realNow: string): Promise<AudioClipResponse> {
    const key = clipKey(text, language);
    const cached = await this.exists(key);
    if (!cached) {
      if (!(await this.store.useDailyAllowance("VOICE_CHARACTERS", realNow, this.dailyCharCap, text.length))) {
        log("warn", "voice_daily_cap_reached", { cap: this.dailyCharCap });
        throw new HttpError(429, "VOICE_DAILY_LIMIT", "Today's voice allowance is used up; the message is shown as text instead.");
      }
      const out = await this.polly.send(
        new SynthesizeSpeechCommand({
          Engine: "neural",
          VoiceId: VOICE_ID,
          LanguageCode: POLLY_LANGUAGE[language],
          OutputFormat: "mp3",
          Text: text,
        }),
      );
      if (!out.AudioStream) throw new Error("Amazon Polly returned no audio");
      const audio = await out.AudioStream.transformToByteArray();
      await this.s3.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: audio, ContentType: "audio/mpeg" }));
      log("info", "voice_clip_created", { language, characters: text.length, bytes: audio.byteLength });
    }
    const url = await getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
      expiresIn: CLIP_LINK_SECONDS,
    });
    return { url, expiresAt: new Date(Date.parse(realNow) + CLIP_LINK_SECONDS * 1000).toISOString(), language, cached };
  }

  private async exists(key: string): Promise<boolean> {
    try {
      await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return true;
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if ((error as Error).name === "NotFound" || status === 404) return false;
      throw error;
    }
  }
}

/** Used where Polly is not set up, such as the local server: callers show the text instead. */
export class UnavailableVoiceClips implements VoiceClips {
  async clip(): Promise<AudioClipResponse> {
    throw new HttpError(503, "VOICE_UNAVAILABLE", "Voice needs the deployed API with Amazon Polly; the message is shown as text instead.");
  }
}

/** The clip for one queued driver message, in the driver's language unless another is asked for. */
export async function announcementAudio(
  ctx: ServiceContext,
  voice: VoiceClips,
  routeId: string,
  announcementId: string,
  language?: Language,
): Promise<AudioClipResponse> {
  const { state, realNow } = await loadClock(ctx);
  const route = (await loadSchool(ctx)).routes.find((candidate) => candidate.routeId === routeId);
  if (!route) throw notFound(`No route ${routeId}`);
  const otherMode = state.mode === "LIVE" ? "REPLAY" : "LIVE";
  const announcement =
    (await ctx.store.findAnnouncement(state.mode, routeId, announcementId)) ??
    (await ctx.store.findAnnouncement(otherMode, routeId, announcementId));
  if (!announcement) throw notFound(`No announcement ${announcementId} for ${routeId}`);
  const lang = language ?? route.driverLanguage;
  return voice.clip(announcement.text[lang], lang, realNow);
}

/** The parent page's message for the bus's current status, spoken. */
export async function parentAudio(
  ctx: ServiceContext,
  voice: VoiceClips,
  busNumber: number,
  language: Language,
): Promise<AudioClipResponse> {
  const status = await getParentStatus(ctx, busNumber);
  return voice.clip(status.message[language], language, ctx.realNow());
}
