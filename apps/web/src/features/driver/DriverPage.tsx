import { formatIstTime, type Announcement, type Language, type RiskLevel } from "@raahrakshak/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ErrorState, Loading } from "../../components/states";
import { Button, cn } from "../../components/ui";
import { api } from "../../lib/api";
import { useBoard } from "../../lib/queries";
import { VoicePlayer, keepScreenOn } from "../../lib/voice-player";
import { driverDisplay, type Tone } from "./display";
import { DriverSession, POLL_MS, browserTimers } from "./session";

const ROUTE_STORAGE = "raahrakshak.driverRoute";

const TONE: Record<Tone, string> = {
  low: "bg-low text-white",
  moderate: "bg-[#f5b301] text-ink",
  high: "bg-high text-white",
  unknown: "bg-unknown text-white",
};

const LANGUAGE_CHOICES: { value: Language; label: string }[] = [
  { value: "hi", label: "हिन्दी" },
  { value: "en", label: "English" },
];

function readStoredRoute(): string | null {
  try {
    return localStorage.getItem(ROUTE_STORAGE);
  } catch {
    return null;
  }
}

function storeRoute(routeId: string): void {
  try {
    localStorage.setItem(ROUTE_STORAGE, routeId);
  } catch {
    // Without storage the driver picks the bus again next time.
  }
}

export function DriverPage() {
  const board = useBoard();
  const [routeId, setRouteId] = useState<string | null>(readStoredRoute);
  const [language, setLanguage] = useState<Language | null>(null);
  const [session, setSession] = useState<DriverSession | null>(null);
  const [speaking, setSpeaking] = useState<Announcement | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const releaseScreen = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      session?.stop();
      releaseScreen.current?.();
      releaseScreen.current = null;
    },
    [session],
  );

  const detail = useQuery({
    queryKey: ["route", routeId],
    queryFn: () => api.routeDetail(routeId ?? ""),
    enabled: session !== null && routeId !== null,
    refetchInterval: POLL_MS,
  });

  if (board.isPending) return <Loading label="Loading routes..." />;
  if (board.isError) return <ErrorState error={board.error} onRetry={() => void board.refetch()} />;

  const data = board.data;
  const route = data.routes.find((candidate) => candidate.routeId === routeId) ?? null;
  const lang: Language = language ?? route?.driverLanguage ?? "hi";

  const start = () => {
    if (!route) return;
    const next = new DriverSession(route.routeId, lang, {
      briefing: api.briefing,
      announcements: api.announcements,
      audio: api.announcementAudio,
      player: new VoicePlayer(),
      ...browserTimers,
      onSpeaking: setSpeaking,
      onProblem: setProblem,
    });
    setProblem(null);
    setSession(next);
    void next.start();
    void keepScreenOn().then((release) => {
      releaseScreen.current = release;
    });
  };

  if (session && route) {
    const risks = detail.data?.risks ?? data.risks;
    const levels: RiskLevel[] = route.segmentIds.map(
      (segmentId) => risks.find((risk) => risk.segmentId === segmentId)?.level ?? "UNKNOWN",
    );
    const display = driverDisplay(detail.data?.route.status ?? route.status, levels);
    const clock = detail.data?.clock ?? data.clock;
    return (
      <div className={cn("fixed inset-0 z-[2000] flex flex-col p-5", TONE[display.tone])}>
        <div className="flex items-start justify-between gap-3 text-sm font-semibold">
          <span>
            Bus {route.routeNumber}, {route.name.en}
            {clock.mode === "REPLAY" ? ` (replay, ${formatIstTime(clock.now)})` : ""}
          </span>
          <Button variant="secondary" onClick={() => setSession(null)}>
            Stop
          </Button>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <p lang="hi" className="text-7xl leading-tight font-bold sm:text-9xl">
            {display.word.hi}
          </p>
          <p className="mt-4 text-2xl font-semibold">{display.word.en}</p>
        </div>
        <div className="min-h-20 text-center text-sm" aria-live="polite">
          {speaking ? (
            <p>
              Speaking: <span lang={lang}>{speaking.text[lang]}</span>
            </p>
          ) : (
            <p>Listening for messages from the transport in-charge.</p>
          )}
          {problem ? <p className="mt-1 font-semibold">{problem}</p> : null}
        </div>
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 py-4">
      <div>
        <h1 className="text-xl font-bold">
          Driver voice mode{" "}
          <span lang="hi" className="font-normal text-ink-soft">
            ड्राइवर वॉइस मोड
          </span>
        </h1>
        <p className="text-sm text-ink-soft">The phone speaks the in-charge's messages. The screen shows one colour and one word.</p>
      </div>
      <p className="rounded-xl border border-moderate/30 bg-moderate-soft p-3 text-sm">
        Set up and tap Start only while parked at the depot. While driving, do not touch or read the phone (Motor Vehicles Act,
        section 184).
        <span lang="hi" className="mt-1 block">
          डिपो पर खड़े होकर ही शुरू करें। गाड़ी चलाते समय फ़ोन न छुएँ।
        </span>
      </p>

      <section aria-labelledby="driver-bus">
        <h2 id="driver-bus" className="text-sm font-semibold">
          1. Your bus <span lang="hi">· आपकी बस</span>
        </h2>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {data.routes.map((candidate) => (
            <button
              key={candidate.routeId}
              type="button"
              aria-pressed={candidate.routeId === routeId}
              onClick={() => {
                setRouteId(candidate.routeId);
                storeRoute(candidate.routeId);
              }}
              className={cn(
                "flex min-h-16 flex-col items-start justify-center rounded-xl border-2 px-4 py-2 text-left",
                candidate.routeId === routeId ? "border-ink bg-white" : "border-line bg-white/70",
              )}
            >
              <span className="font-bold">
                Bus {candidate.routeNumber}{" "}
                <span lang="hi" className="font-normal">
                  बस {candidate.routeNumber}
                </span>
              </span>
              <span className="text-xs text-ink-soft">Leaves the depot at {candidate.departureTime}</span>
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="driver-language">
        <h2 id="driver-language" className="text-sm font-semibold">
          2. Language <span lang="hi">· भाषा</span>
        </h2>
        <div className="mt-2 flex gap-2">
          {LANGUAGE_CHOICES.map((choice) => (
            <button
              key={choice.value}
              type="button"
              aria-pressed={lang === choice.value}
              onClick={() => setLanguage(choice.value)}
              className={cn(
                "min-h-12 flex-1 rounded-xl border-2 px-4 font-semibold",
                lang === choice.value ? "border-ink bg-white" : "border-line bg-white/70",
              )}
            >
              <span lang={choice.value}>{choice.label}</span>
            </button>
          ))}
        </div>
      </section>

      <Button variant="primary" className="min-h-14 w-full text-base" disabled={!route} onClick={start}>
        Start route <span lang="hi">· रूट शुरू करें</span>
      </Button>
      {data.clock.mode === "REPLAY" ? (
        <p className="text-xs text-ink-soft">
          Demo replay of 18 December 2026: messages follow the replay clock, now at {formatIstTime(data.clock.now)} IST.
        </p>
      ) : null}
    </main>
  );
}
