import type { Announcement, Language, RouteStatus } from "@raahrakshak/shared";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../../lib/api";
import { driverDisplay } from "./display";
import { DriverSession, POLL_MS, type DriverSessionDeps } from "./session";

function announcement(n: number, kind: Announcement["kind"], playCount: 1 | 2): Announcement {
  const createdAt = `2026-12-19T10:00:0${n}.000Z`;
  const announcementId = `00000000-0000-4000-8000-00000000000${n}`;
  return {
    announcementId,
    mode: "REPLAY",
    routeId: "route-2",
    kind,
    clockTime: "2026-12-18T00:35:00.000Z",
    createdAt,
    cursor: `${createdAt}#${announcementId}`,
    text: { hi: `hi ${n}`, en: `en ${n}` },
    playCount,
    segmentId: null,
  };
}

function setup(newMessages: Announcement[]) {
  const briefing = announcement(1, "BRIEFING", 1);
  const plays: string[] = [];
  const waits: number[] = [];
  const scheduled: number[] = [];
  const deps = {
    briefing: async () => ({ announcement: briefing }),
    announcements: vi.fn(async () => ({ announcements: newMessages })),
    audio: async (_routeId: string, announcementId: string, language: Language) => ({
      url: `clip-${announcementId.slice(-1)}-${language}`,
      expiresAt: "2026-12-19T10:10:00.000Z",
      language,
      cached: true,
    }),
    player: {
      unlock: vi.fn(async () => {}),
      play: vi.fn(async (url: string) => {
        plays.push(url);
      }),
      stop: vi.fn(),
    },
    wait: async (ms: number) => {
      waits.push(ms);
    },
    schedule: (_callback: () => void, ms: number) => {
      scheduled.push(ms);
      return () => {};
    },
    onSpeaking: vi.fn(),
    onProblem: vi.fn(),
  } satisfies DriverSessionDeps;
  return { briefing, plays, waits, scheduled, deps, session: new DriverSession("route-2", "hi", deps) };
}

describe("DriverSession", () => {
  it("speaks the briefing once, then a new HIGH message twice, five seconds apart", async () => {
    const { briefing, plays, waits, scheduled, deps, session } = setup([announcement(2, "HIGH_RISK", 2)]);

    await session.start();
    await session.idle();
    await session.poll();
    await session.idle();

    expect(deps.player.unlock).toHaveBeenCalledOnce();
    expect(deps.announcements).toHaveBeenCalledWith("route-2", briefing.cursor);
    expect(plays).toEqual(["clip-1-hi", "clip-2-hi", "clip-2-hi"]);
    expect(waits).toEqual([5000]);
    expect(scheduled).toEqual([POLL_MS]);
  });

  it("goes quiet and stops asking for messages when the driver taps Stop", async () => {
    const { plays, deps, session } = setup([announcement(2, "STATUS", 2)]);
    await session.start();
    await session.idle();
    session.stop();
    await session.poll();

    expect(deps.player.stop).toHaveBeenCalled();
    expect(deps.announcements).not.toHaveBeenCalled();
    expect(plays).toEqual(["clip-1-hi"]);
  });

  it("carries on when there is no clip, pointing the driver to the screen instead of text", async () => {
    const { plays, deps, session } = setup([announcement(2, "STATUS", 2)]);
    deps.audio = async () => {
      throw new ApiError(429, "VOICE_DAILY_LIMIT", "Today's voice allowance is used up; the message is shown as text instead.");
    };

    await session.start();
    await session.idle();
    await session.poll();
    await session.idle();

    expect(plays).toEqual([]);
    expect(deps.announcements).toHaveBeenCalledOnce();
    expect(deps.onProblem).toHaveBeenCalledWith("Today's voice allowance is used up. The colour and word on screen still update.");
  });
});

describe("driverDisplay", () => {
  const status: RouteStatus = {
    routeId: "route-2",
    status: "DELAYED",
    delayMinutes: 30,
    reasonCode: "FOG",
    note: null,
    updatedAt: "2026-12-18T00:40:00.000Z",
    mode: "REPLAY",
  };

  it("puts the in-charge's decision before the fog level", () => {
    expect(driverDisplay(status, ["HIGH"])).toEqual({ tone: "moderate", word: { hi: "रुकें", en: "Wait: 30 min late" } });
    expect(driverDisplay({ ...status, status: "CANCELLED", delayMinutes: null }, ["LOW"]).tone).toBe("high");
  });

  it("otherwise shows the worst stretch on the route, with missing data as unknown", () => {
    expect(driverDisplay(undefined, ["LOW", "MODERATE", "HIGH"]).word.hi).toBe("सावधान");
    expect(driverDisplay(undefined, ["LOW", "UNKNOWN"]).tone).toBe("unknown");
    expect(driverDisplay(undefined, ["LOW", "LOW"]).word.en).toBe("No fog alert");
  });
});
