import {
  REPORT_LABELS,
  REPORT_TYPES,
  formatIstTime,
  type LatLon,
  type ReportResponse,
  type ReportType,
  type Segment,
} from "@raahrakshak/shared";
import { useEffect, useRef, useState } from "react";
import { RiskBadge } from "../../components/badges";
import { ErrorState, Loading } from "../../components/states";
import { cn } from "../../components/ui";
import { useBoard, useSubmitReport } from "../../lib/queries";
import { riskFor } from "../board/summary";

const ROUTE_STORAGE = "raahrakshak.attendantRoute";

const REPORT_BUTTON: Record<ReportType, string> = {
  DENSE_FOG: "border-high bg-high-soft text-high",
  POOR_VISIBILITY: "border-moderate bg-moderate-soft text-moderate",
  LIGHT_FOG: "border-moderate/40 bg-white text-ink",
  CLEAR: "border-low bg-low-soft text-low",
};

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
    // Without storage the attendant simply picks the bus again next time.
  }
}

/** One reading for this report only; never watched continuously. */
function currentLocation(): Promise<LatLon | undefined> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) {
      resolve(undefined);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lon: position.coords.longitude }),
      () => resolve(undefined),
      { timeout: 5000, maximumAge: 60_000 },
    );
  });
}

export function AttendantPage() {
  const board = useBoard();
  const report = useSubmitReport();
  const [routeId, setRouteId] = useState<string | null>(readStoredRoute);
  const [segmentId, setSegmentId] = useState<string | null>(null);
  const [shareLocation, setShareLocation] = useState(false);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  // On a phone the confirmation sits below the big buttons; bring it into view.
  useEffect(() => {
    if (report.data || report.error) resultRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
  }, [report.data, report.error]);

  if (board.isPending) return <Loading label="Loading your route..." />;
  if (board.isError) return <ErrorState error={board.error} onRetry={() => void board.refetch()} />;

  const data = board.data;
  const route = data.routes.find((candidate) => candidate.routeId === routeId) ?? null;
  const segment = route && segmentId ? (data.segments.find((candidate) => candidate.segmentId === segmentId) ?? null) : null;

  const send = async (reportType: ReportType) => {
    if (!route || !segment) return;
    setSending(true);
    const location = shareLocation ? await currentLocation() : undefined;
    setSending(false);
    report.mutate({
      routeId: route.routeId,
      body: {
        segmentId: segment.segmentId,
        reportType,
        reporterRole: "ATTENDANT",
        ...(location ? { location } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      },
    });
  };

  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 py-4">
      <div>
        <h1 className="text-xl font-bold">
          Attendant report{" "}
          <span lang="hi" className="font-normal text-ink-soft">
            अटेंडेंट रिपोर्ट
          </span>
        </h1>
        <p className="text-sm text-ink-soft">Tap what you see at your stop. The time is added for you.</p>
        {data.clock.mode === "REPLAY" ? (
          <p className="mt-2 rounded-lg bg-ink/5 p-2 text-xs">
            Demo replay of 18 December 2026: your report is saved as simulated, at the replay time {formatIstTime(data.clock.now)}{" "}
            IST.
          </p>
        ) : null}
      </div>

      <section aria-labelledby="bus-heading">
        <h2 id="bus-heading" className="text-sm font-semibold">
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
                setSegmentId(null);
                report.reset();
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
              <span className="text-xs text-ink-soft">{candidate.name.en}</span>
            </button>
          ))}
        </div>
      </section>

      {route ? (
        <section aria-labelledby="where-heading">
          <h2 id="where-heading" className="text-sm font-semibold">
            2. Where are you? <span lang="hi">· आप कहाँ हैं?</span>
          </h2>
          <ol className="mt-2 space-y-2">
            {route.segmentIds.map((id, index) => {
              const candidate = data.segments.find((item) => item.segmentId === id);
              if (!candidate) return null;
              const risk = riskFor(data, id);
              return (
                <li key={id}>
                  <button
                    type="button"
                    aria-pressed={id === segmentId}
                    onClick={() => {
                      setSegmentId(id);
                      report.reset();
                    }}
                    className={cn(
                      "flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border-2 px-4 py-2 text-left",
                      id === segmentId ? "border-ink bg-white" : "border-line bg-white/70",
                    )}
                  >
                    <span>
                      <span className="font-semibold">
                        {index + 1}. {candidate.name.en}
                      </span>{" "}
                      <span lang="hi" className="text-ink-soft">
                        {candidate.name.hi}
                      </span>
                    </span>
                    <RiskBadge level={risk?.level ?? "UNKNOWN"} />
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      {route && segment ? (
        <section aria-labelledby="see-heading">
          <h2 id="see-heading" className="text-sm font-semibold">
            3. What do you see at {segment.name.en}? <span lang="hi">· क्या दिख रहा है?</span>
          </h2>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {REPORT_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                disabled={report.isPending || sending}
                onClick={() => void send(type)}
                className={cn(
                  "flex min-h-24 flex-col items-center justify-center rounded-xl border-2 p-3 text-center disabled:opacity-60",
                  REPORT_BUTTON[type],
                )}
              >
                <span lang="hi" className="text-lg font-bold">
                  {REPORT_LABELS[type].hi}
                </span>
                <span className="text-sm">{REPORT_LABELS[type].en}</span>
              </button>
            ))}
          </div>
          <label className="mt-3 flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={shareLocation}
              onChange={(event) => setShareLocation(event.target.checked)}
            />
            <span>Attach my location to this report (optional). It is read once and never tracked.</span>
          </label>
          <label className="mt-2 block text-sm">
            <span className="block text-xs font-semibold">Note (optional)</span>
            <input
              className="mt-1 w-full rounded-lg border border-line bg-white px-2 py-1.5"
              maxLength={200}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
        </section>
      ) : null}

      {report.isPending || sending ? <Loading label="Sending..." /> : null}
      <div ref={resultRef}>
        {report.data && segment ? <ReportResult result={report.data} segment={segment} /> : null}
        {report.error ? (
          <p role="alert" className="rounded-xl bg-high-soft p-3 text-sm text-high">
            {report.error.message}
          </p>
        ) : null}
      </div>
    </main>
  );
}

function ReportResult({ result, segment }: { result: ReportResponse; segment: Segment }) {
  const { report, risk } = result;
  return (
    <div role="status" className="space-y-1 rounded-xl border border-low/30 bg-low-soft p-4 text-sm">
      <p className="font-semibold">
        {result.duplicate ? "Already received" : "Report sent"}{" "}
        <span lang="hi">· {result.duplicate ? "पहले ही मिल गई" : "रिपोर्ट भेज दी गई"}</span>
      </p>
      <p>
        {REPORT_LABELS[report.reportType].en} at {segment.name.en}, {formatIstTime(report.reportedAt)} IST
        {report.isSimulated ? " (simulated)" : ""}.
      </p>
      {risk ? (
        <p className="flex flex-wrap items-center gap-1.5">
          {segment.name.en} is now <RiskBadge level={risk.level} score={risk.score} />
        </p>
      ) : null}
      {result.becameHigh ? (
        <p className="font-semibold">The in-charge has been alerted, and drivers on this stretch will hear a warning.</p>
      ) : null}
    </div>
  );
}
