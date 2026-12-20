import {
  HIGH_THRESHOLD,
  MODERATE_THRESHOLD,
  describeContribution,
  formatIstTime,
  formatPoints,
  routesUsingSegment,
  type BoardResponse,
} from "@raahrakshak/shared";
import { RiskBadge } from "../../components/badges";
import { Card, cn } from "../../components/ui";
import { riskFor } from "./summary";

export function SegmentPanel({ board, segmentId }: { board: BoardResponse; segmentId: string }) {
  const segment = board.segments.find((candidate) => candidate.segmentId === segmentId);
  if (!segment) return null;
  const risk = riskFor(board, segmentId);
  const routes = routesUsingSegment(segmentId, board.routes);

  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">
            {segment.name.en}{" "}
            <span lang="hi" className="font-normal text-ink-soft">
              {segment.name.hi}
            </span>
          </h2>
          <p className="text-xs text-ink-soft">
            {(segment.lengthMeters / 1000).toFixed(1)} km, on {routes.map((route) => route.name.en).join(" and ")}
          </p>
        </div>
        <RiskBadge level={risk?.level ?? "UNKNOWN"} score={risk?.score} />
      </div>

      {risk ? (
        <>
          <h3 className="mt-4 text-xs font-semibold tracking-wide text-ink-soft uppercase">Why</h3>
          <ul className="mt-2 space-y-2">
            {risk.contributions.map((part) => (
              <li key={`${part.kind}-${part.kind === "REPORT" ? part.reportId : ""}`} className="flex gap-3 text-sm">
                <span
                  className={cn(
                    "w-9 shrink-0 text-right font-semibold tabular-nums",
                    part.points > 0 ? "text-high" : part.points < 0 ? "text-low" : "text-ink-soft",
                  )}
                >
                  {formatPoints(part.points)}
                </span>
                <span>{describeContribution(part)}</span>
              </li>
            ))}
            {risk.notes.map((note) => (
              <li key={note.code} className="flex gap-3 text-sm text-ink-soft">
                <span className="w-9 shrink-0 text-right" aria-hidden>
                  ·
                </span>
                <span>{note.message}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-ink-soft">
            {risk.score === null ? "Score not calculated" : `Score ${risk.score} of 100`}. High from {HIGH_THRESHOLD}, moderate
            from {MODERATE_THRESHOLD}. Evaluated at {formatIstTime(risk.evaluatedAt)} IST with rules {risk.algorithmVersion}.
          </p>
        </>
      ) : (
        <p className="mt-3 text-sm text-ink-soft">Not evaluated yet. Press Refresh risk.</p>
      )}
    </Card>
  );
}
