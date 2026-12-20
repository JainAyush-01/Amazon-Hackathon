import { Bus, CircleHelp, OctagonAlert, Route } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../components/ui";
import type { BoardSummary } from "./summary";

function Stat({ label, value, icon, alert }: { label: string; value: number; icon: ReactNode; alert?: boolean }) {
  return (
    <div className={cn("rounded-xl border bg-white p-4 shadow-sm", alert ? "border-high/40" : "border-line")}>
      <p className="flex items-center gap-1.5 text-xs font-medium text-ink-soft">
        {icon}
        {label}
      </p>
      <p className={cn("mt-1 text-2xl font-bold tabular-nums", alert ? "text-high" : "text-ink")}>{value}</p>
    </div>
  );
}

export function SummaryCards({ summary }: { summary: BoardSummary }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Stat label="Routes monitored" value={summary.routes} icon={<Route className="size-3.5" aria-hidden />} />
      <Stat
        label="High-risk stretches"
        value={summary.highSegments}
        alert={summary.highSegments > 0}
        icon={<OctagonAlert className="size-3.5" aria-hidden />}
      />
      <Stat
        label="Buses delayed or cancelled"
        value={summary.busesNotOnTime}
        alert={summary.busesNotOnTime > 0}
        icon={<Bus className="size-3.5" aria-hidden />}
      />
      <Stat label="Stretches with unknown risk" value={summary.unknownSegments} icon={<CircleHelp className="size-3.5" aria-hidden />} />
    </div>
  );
}
