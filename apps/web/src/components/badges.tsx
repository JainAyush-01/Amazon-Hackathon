import type { RouteStatus, RiskLevel } from "@raahrakshak/shared";
import { LEVEL_STYLE, STATUS_STYLE } from "../lib/styles";
import { cn } from "./ui";

export function RiskBadge({ level, score, className }: { level: RiskLevel; score?: number | null; className?: string }) {
  const style = LEVEL_STYLE[level];
  const Icon = style.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset",
        style.badge,
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {style.label}
      {score !== undefined && score !== null ? <span className="font-normal tabular-nums">{score}</span> : null}
    </span>
  );
}

export function StatusBadge({ status }: { status: RouteStatus }) {
  const style = STATUS_STYLE[status.status];
  const minutes = status.status === "DELAYED" && status.delayMinutes ? ` ${status.delayMinutes} min` : "";
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset", style.badge)}>
      {style.label}
      {minutes}
    </span>
  );
}
