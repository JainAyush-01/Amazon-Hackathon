import type { EmailStatus } from "@raahrakshak/shared";
import { dispatch } from "../src/local/dispatch";
import { createLocalContext } from "../src/local/local-context";
import type { ServiceContext } from "../src/services/context";
import type { EmailMessage, Notifier } from "../src/services/notifier";
import type { FetchLike } from "../src/services/providers";
import { seedDemo } from "../src/services/operations";
import type { VoiceClips } from "../src/services/voice";

export const DEMO_KEY = "test-demo-key-0123456789";
/** 06:05 IST on Dec 18, 2026, when Bus 1's attendant reports dense fog at the canal bridge. */
export const SIX_OH_FIVE = "2026-12-18T00:35:00.000Z";

export class RecordingNotifier implements Notifier {
  readonly sent: EmailMessage[] = [];
  async send(message: EmailMessage): Promise<EmailStatus> {
    this.sent.push(message);
    return "PUBLISHED";
  }
}

export interface TestApp {
  ctx: ServiceContext;
  notifier: RecordingNotifier;
  /** Moves real time forward; each request already advances it by a second. */
  advance(seconds: number): void;
  call(method: string, url: string, body?: unknown, headers?: Record<string, string>): Promise<{ status: number; body: any }>;
  demo(method: string, url: string, body?: unknown): Promise<{ status: number; body: any }>;
}

export async function createTestApp(
  options: { fetchImpl?: FetchLike; seed?: boolean; voice?: (ctx: ServiceContext) => VoiceClips } = {},
): Promise<TestApp> {
  let realTime = Date.parse("2026-12-19T10:00:00.000Z");
  let ids = 0;
  const notifier = new RecordingNotifier();
  const ctx = createLocalContext({
    demoKey: DEMO_KEY,
    notifier,
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    realNow: () => new Date((realTime += 1000)).toISOString(),
    newId: () => `00000000-0000-4000-8000-${String(++ids).padStart(12, "0")}`,
  });
  if (options.seed !== false) await seedDemo(ctx);
  const voice = options.voice?.(ctx);

  const call: TestApp["call"] = async (method, url, body, headers = {}) => {
    const result = await dispatch(
      { method, url, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? "" : JSON.stringify(body) },
      ctx,
      voice,
    );
    return { status: result.statusCode ?? 0, body: result.body ? JSON.parse(result.body) : null };
  };
  return {
    ctx,
    notifier,
    advance: (seconds) => {
      realTime += seconds * 1000;
    },
    call,
    demo: (method, url, body) => call(method, url, body, { "x-demo-key": DEMO_KEY }),
  };
}

/** A fetch stand-in that answers by URL prefix and records what was asked. */
export function fakeFetch(routes: Record<string, () => Response | Promise<Response>>): FetchLike & { urls: string[] } {
  const urls: string[] = [];
  const impl = async (url: string) => {
    urls.push(url);
    const match = Object.keys(routes).find((prefix) => url.startsWith(prefix));
    if (!match) throw new Error(`unexpected fetch ${url}`);
    return routes[match]!();
  };
  return Object.assign(impl, { urls });
}

export const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
