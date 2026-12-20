import {
  BUS_STATUSES,
  type BoardResponse,
  type BusStatus,
  type RouteWithStatus,
  type StatusReason,
} from "@raahrakshak/shared";
import { useState, type FormEvent } from "react";
import { StatusBadge } from "../../components/badges";
import { Button, Card, cn } from "../../components/ui";
import { useSetStatus } from "../../lib/queries";
import { EMAIL_STATUS_TEXT, LEVEL_STYLE, STATUS_STYLE } from "../../lib/styles";
import { levelFor } from "./summary";

const DELAY_CHOICES = [10, 15, 20, 30, 45, 60, 90, 120];

export function RoutesPanel({
  board,
  selectedSegmentId,
  onSelectSegment,
}: {
  board: BoardResponse;
  selectedSegmentId: string | null;
  onSelectSegment: (segmentId: string) => void;
}) {
  return (
    <Card>
      <h2 className="font-semibold">Routes</h2>
      <ul className="mt-3 space-y-3">
        {board.routes.map((route) => (
          <li key={route.routeId} className="rounded-lg border border-line p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{route.name.en}</p>
                <p className="text-xs text-ink-soft">
                  Bus {route.routeNumber}, leaves the depot at {route.departureTime}
                </p>
              </div>
              <StatusBadge status={route.status} />
            </div>
            <ol className="mt-2 flex flex-wrap gap-1.5" aria-label={`Stretches on ${route.name.en}, in driving order`}>
              {route.segmentIds.map((segmentId, index) => {
                const segment = board.segments.find((candidate) => candidate.segmentId === segmentId);
                const style = LEVEL_STYLE[levelFor(board, segmentId)];
                const Icon = style.icon;
                const selected = segmentId === selectedSegmentId;
                return (
                  <li key={segmentId}>
                    <button
                      type="button"
                      onClick={() => onSelectSegment(segmentId)}
                      aria-pressed={selected}
                      title={`${segment?.name.en ?? segmentId}: ${style.label}`}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs ring-1 ring-inset",
                        style.badge,
                        selected && "outline-2 outline-offset-1 outline-ink",
                      )}
                    >
                      <span className="tabular-nums">{index + 1}</span>
                      <Icon className="size-3" aria-hidden />
                      {segment?.name.en ?? segmentId}
                    </button>
                  </li>
                );
              })}
            </ol>
            <StatusForm route={route} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function StatusForm({ route }: { route: RouteWithStatus }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<BusStatus>(route.status.status);
  const [minutes, setMinutes] = useState<number>(route.status.delayMinutes ?? 30);
  const [reason, setReason] = useState<StatusReason>("FOG");
  const [note, setNote] = useState(route.status.note ?? "");
  const mutation = useSetStatus();

  if (!open) {
    return (
      <Button className="mt-3" onClick={() => setOpen(true)}>
        Change bus status
      </Button>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    mutation.mutate({
      routeId: route.routeId,
      body: {
        status,
        reasonCode: reason,
        ...(status === "DELAYED" ? { delayMinutes: minutes } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      },
    });
  };

  const result = mutation.data;
  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-lg bg-mist p-3">
      <fieldset>
        <legend className="text-xs font-semibold">Bus {route.routeNumber} status</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {BUS_STATUSES.map((option) => (
            <label
              key={option}
              className={cn(
                "cursor-pointer rounded-lg border px-3 py-1.5 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink",
                status === option ? "border-ink bg-white font-semibold" : "border-line bg-white/70",
              )}
            >
              <input
                type="radio"
                className="sr-only"
                name={`status-${route.routeId}`}
                value={option}
                checked={status === option}
                onChange={() => setStatus(option)}
              />
              {STATUS_STYLE[option].label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-3">
        {status === "DELAYED" ? (
          <label className="text-sm">
            <span className="block text-xs font-semibold">Delay</span>
            <select
              className="mt-1 rounded-lg border border-line bg-white px-2 py-1.5"
              value={minutes}
              onChange={(event) => setMinutes(Number(event.target.value))}
            >
              {DELAY_CHOICES.map((choice) => (
                <option key={choice} value={choice}>
                  {choice} minutes
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="text-sm">
          <span className="block text-xs font-semibold">Reason</span>
          <select
            className="mt-1 rounded-lg border border-line bg-white px-2 py-1.5"
            value={reason}
            onChange={(event) => setReason(event.target.value as StatusReason)}
          >
            <option value="FOG">Fog</option>
            <option value="OTHER">Other</option>
          </select>
        </label>
      </div>
      <label className="block text-sm">
        <span className="block text-xs font-semibold">Note for the board (optional, not sent to parents)</span>
        <input
          className="mt-1 w-full rounded-lg border border-line bg-white px-2 py-1.5"
          maxLength={200}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={mutation.isPending}>
          {mutation.isPending ? "Saving..." : "Save status"}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setOpen(false);
            mutation.reset();
          }}
        >
          Close
        </Button>
      </div>
      {result ? (
        <p role="status" className="text-sm">
          {result.changed && result.notification
            ? `Saved. A spoken message for Bus ${route.routeNumber}'s driver is queued. ${EMAIL_STATUS_TEXT[result.notification.emailStatus]}.`
            : "No change: the bus already had this status."}
        </p>
      ) : null}
      {mutation.error ? (
        <p role="alert" className="text-sm text-high">
          {mutation.error.message}
        </p>
      ) : null}
    </form>
  );
}
