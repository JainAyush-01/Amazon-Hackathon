import { PollyClient, SynthesizeSpeechCommand } from "@aws-sdk/client-polly";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PollyVoiceClips } from "../src/services/voice";
import { createTestApp } from "./helpers";

const polly = mockClient(PollyClient);
const s3 = mockClient(S3Client);
const options = { region: "ap-south-1", credentials: { accessKeyId: "test", secretAccessKey: "test" } };
const MP3 = new Uint8Array([0xff, 0xf3, 0x44, 0xc4]);
const notFound = Object.assign(new Error("NotFound"), { name: "NotFound", $metadata: { httpStatusCode: 404 } });

function voiceApp(dailyCharCap = 5000) {
  return createTestApp({
    voice: (ctx) => new PollyVoiceClips(new PollyClient(options), new S3Client(options), "raahrakshak-clips", ctx.store, dailyCharCap),
  });
}

beforeEach(() => {
  polly.on(SynthesizeSpeechCommand).resolves({ AudioStream: { transformToByteArray: async () => MP3 } } as never);
  s3.on(PutObjectCommand).resolves({});
});

afterEach(() => {
  polly.reset();
  s3.reset();
});

describe("voice clips", () => {
  it("has Polly speak a driver message once, keeps it in S3 and hands out a short-lived link", async () => {
    s3.on(HeadObjectCommand).rejectsOnce(notFound).resolves({});
    const app = await voiceApp();
    const { announcement } = (await app.call("POST", "/routes/route-2/status", { status: "DELAYED", delayMinutes: 30, reasonCode: "FOG" })).body;
    const url = `/routes/route-2/announcements/${announcement.announcementId}/audio`;

    const first = await app.call("GET", url);
    const again = await app.call("GET", url);

    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ language: "hi", cached: false });
    expect(first.body.url).toMatch(/^https:\/\/raahrakshak-clips\.s3\.ap-south-1\.amazonaws\.com\/clips\/hi\/[0-9a-f]{64}\.mp3\?.*X-Amz-Expires=600/);
    expect(again.body).toMatchObject({ cached: true });
    expect(polly.commandCalls(SynthesizeSpeechCommand).map((call) => call.args[0].input)).toEqual([
      {
        Engine: "neural",
        VoiceId: "Kajal",
        LanguageCode: "hi-IN",
        OutputFormat: "mp3",
        Text: "रूट 2 की बस 30 मिनट देर से चलेगी। डिपो पर ही रुकें।",
      },
    ]);
    expect(s3.commandCalls(PutObjectCommand)[0]!.args[0].input).toMatchObject({ Bucket: "raahrakshak-clips", ContentType: "audio/mpeg" });
  });

  it("speaks the parent page's message in the language asked for", async () => {
    s3.on(HeadObjectCommand).rejects(notFound);
    const app = await voiceApp();
    await app.call("POST", "/routes/route-2/status", { status: "DELAYED", delayMinutes: 30, reasonCode: "FOG" });

    const english = await app.call("GET", "/parent/2/audio?lang=en");

    expect(english.body).toMatchObject({ language: "en", cached: false });
    expect(polly.commandCalls(SynthesizeSpeechCommand)[0]!.args[0].input).toMatchObject({
      LanguageCode: "en-IN",
      Text: "Winter Demo School: Bus 2 will run 30 minutes late because of fog.",
    });
  });

  it("stops making new clips once the day's character allowance is used", async () => {
    s3.on(HeadObjectCommand).rejects(notFound);
    const app = await voiceApp(20);
    const response = await app.call("GET", "/parent/1/audio");
    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe("VOICE_DAILY_LIMIT");
    expect(polly.commandCalls(SynthesizeSpeechCommand)).toHaveLength(0);
  });

  it("refuses unknown messages and languages, and says so where Polly is not set up", async () => {
    s3.on(HeadObjectCommand).rejects(notFound);
    const app = await voiceApp();
    const missing = await app.call("GET", "/routes/route-1/announcements/00000000-0000-4000-8000-999999999999/audio");
    const tamil = await app.call("GET", "/parent/1/audio?lang=ta");
    expect([missing.status, missing.body.error.code]).toEqual([404, "NOT_FOUND"]);
    expect([tamil.status, tamil.body.error.message]).toEqual([400, "lang must be hi or en"]);

    const local = await createTestApp();
    const unavailable = await local.call("GET", "/parent/1/audio");
    expect([unavailable.status, unavailable.body.error.code]).toEqual([503, "VOICE_UNAVAILABLE"]);
  });
});
