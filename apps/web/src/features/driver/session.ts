import { REPEAT_GAP_SECONDS, type Announcement, type AudioClipResponse, type Language } from "@raahrakshak/shared";
import { ApiError } from "../../lib/api";
import type { Player } from "../../lib/voice-player";

/** Driver mode asks for new messages this often. */
export const POLL_MS = 20_000;

export interface DriverSessionDeps {
  briefing(routeId: string): Promise<{ announcement: Announcement }>;
  announcements(routeId: string, after: string | null): Promise<{ announcements: Announcement[] }>;
  audio(routeId: string, announcementId: string, language: Language): Promise<AudioClipResponse>;
  player: Player;
  wait(ms: number): Promise<void>;
  /** Runs `callback` after `ms`; returns a function that cancels it. */
  schedule(callback: () => void, ms: number): () => void;
  onSpeaking(announcement: Announcement | null): void;
  onProblem(message: string | null): void;
}

export const browserTimers: Pick<DriverSessionDeps, "wait" | "schedule"> = {
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  schedule: (callback, ms) => {
    const id = setTimeout(callback, ms);
    return () => clearTimeout(id);
  },
};

function problemText(error: unknown): string {
  // The driver is not meant to read message text, so a missing clip falls back to the screen's colour and word.
  if (error instanceof ApiError && error.code === "VOICE_DAILY_LIMIT") {
    return "Today's voice allowance is used up. The colour and word on screen still update.";
  }
  if (error instanceof ApiError && error.code === "VOICE_UNAVAILABLE") {
    return "Voice is not available here. The colour and word on screen still update.";
  }
  if (error instanceof ApiError && error.code === "NETWORK_ERROR") return "No connection. Trying again in 20 seconds.";
  return "A message could not be played.";
}

/**
 * One driver's voice session: the start-of-route briefing, then every new message for the route, each spoken
 * in turn. HIGH-risk and status messages play twice, five seconds apart.
 */
export class DriverSession {
  private cursor: string | null = null;
  private readonly queue: Announcement[] = [];
  private active = false;
  private draining: Promise<void> | null = null;
  private cancelPoll: (() => void) | null = null;

  constructor(
    private readonly routeId: string,
    private readonly language: Language,
    private readonly deps: DriverSessionDeps,
  ) {}

  /** Call from the Start tap: the first sound must start inside a user gesture. */
  async start(): Promise<void> {
    this.active = true;
    const unlocked = this.deps.player.unlock();
    try {
      const { announcement } = await this.deps.briefing(this.routeId);
      await unlocked;
      this.cursor = announcement.cursor;
      this.enqueue([announcement]);
    } catch (error) {
      this.deps.onProblem(problemText(error));
    } finally {
      this.schedulePoll();
    }
  }

  stop(): void {
    this.active = false;
    this.cancelPoll?.();
    this.cancelPoll = null;
    this.queue.length = 0;
    this.deps.player.stop();
    this.deps.onSpeaking(null);
  }

  /** Resolves once everything queued so far has been spoken. */
  async idle(): Promise<void> {
    while (this.draining) await this.draining;
  }

  async poll(): Promise<void> {
    if (!this.active) return;
    try {
      const { announcements } = await this.deps.announcements(this.routeId, this.cursor);
      const last = announcements.at(-1);
      if (last) {
        this.cursor = last.cursor;
        this.enqueue(announcements);
      }
      this.deps.onProblem(null);
    } catch (error) {
      this.deps.onProblem(problemText(error));
    }
  }

  private schedulePoll(): void {
    if (!this.active) return;
    this.cancelPoll = this.deps.schedule(() => {
      void this.poll().finally(() => this.schedulePoll());
    }, POLL_MS);
  }

  private enqueue(announcements: Announcement[]): void {
    this.queue.push(...announcements);
    this.draining ??= this.drain().finally(() => {
      this.draining = null;
    });
  }

  private async drain(): Promise<void> {
    for (let next = this.queue.shift(); next && this.active; next = this.queue.shift()) {
      this.deps.onSpeaking(next);
      try {
        const clip = await this.deps.audio(this.routeId, next.announcementId, this.language);
        for (let time = 0; time < next.playCount && this.active; time++) {
          if (time > 0) await this.deps.wait(REPEAT_GAP_SECONDS * 1000);
          await this.deps.player.play(clip.url);
        }
      } catch (error) {
        this.deps.onProblem(problemText(error));
      }
    }
    this.deps.onSpeaking(null);
  }
}
