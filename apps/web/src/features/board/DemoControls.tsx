import { formatIstTime, type ClockView } from "@raahrakshak/shared";
import { FlaskConical, Pause, Play, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Button, Card } from "../../components/ui";
import { ApiError, getDemoKey, setDemoKey } from "../../lib/api";
import { useResetReplay, useSetMode, useSimulateReport } from "../../lib/queries";
import { replayTimeIso, replayTimeOptions } from "../../lib/replay-time";

const TIME_OPTIONS = replayTimeOptions();

/** The latest five-minute step at or before the replay clock. */
function nearestOption(now: string): string {
  const current = formatIstTime(now);
  return [...TIME_OPTIONS].reverse().find((option) => option <= current) ?? TIME_OPTIONS[0] ?? "05:30";
}

export function DemoControls({ clock }: { clock: ClockView }) {
  const [key, setKey] = useState(getDemoKey);
  const [time, setTime] = useState(() => nearestOption(clock.now));
  const setMode = useSetMode();
  const reset = useResetReplay();
  const simulate = useSimulateReport();
  const busy = setMode.isPending || reset.isPending || simulate.isPending;
  const error = setMode.error ?? reset.error ?? simulate.error;
  const replay = clock.mode === "REPLAY";

  return (
    <Card>
      <h2 className="font-semibold">Demo controls</h2>
      <p className="mt-1 text-xs text-ink-soft">
        For presenting the demo. Switching mode or moving the replay clock needs the team's demo key; it is not user security.
      </p>
      <label className="mt-3 block text-sm">
        <span className="block text-xs font-semibold">Demo key</span>
        <input
          type="password"
          autoComplete="off"
          className="mt-1 w-full rounded-lg border border-line px-2 py-1.5"
          value={key}
          onChange={(event) => {
            setKey(event.target.value);
            setDemoKey(event.target.value.trim());
          }}
        />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant={replay ? "primary" : "secondary"} disabled={busy} onClick={() => setMode.mutate({ mode: "REPLAY" })}>
          Replay 18 Dec
        </Button>
        <Button variant={!replay ? "primary" : "secondary"} disabled={busy} onClick={() => setMode.mutate({ mode: "LIVE" })}>
          Live data
        </Button>
      </div>
      {replay ? (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="text-sm">
            <span className="block text-xs font-semibold">Replay time (IST)</span>
            <select
              className="mt-1 rounded-lg border border-line bg-white px-2 py-1.5"
              value={time}
              onChange={(event) => setTime(event.target.value)}
            >
              {TIME_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <Button disabled={busy} onClick={() => setMode.mutate({ mode: "REPLAY", replayTime: replayTimeIso(time) })}>
            Jump
          </Button>
          <Button disabled={busy} onClick={() => setMode.mutate({ mode: "REPLAY", running: !clock.running })}>
            {clock.running ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
            {clock.running ? "Pause clock" : "Run clock"}
          </Button>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => reset.mutate()}>
          <RotateCcw className="size-4" aria-hidden />
          Reset replay to 05:30
        </Button>
        <Button disabled={busy} onClick={() => simulate.mutate()}>
          <FlaskConical className="size-4" aria-hidden />
          Simulate dense fog at the canal bridge
        </Button>
      </div>
      {simulate.data ? (
        <p role="status" className="mt-2 text-sm">
          Simulated report saved; the canal bridge is now {simulate.data.risk?.level.toLowerCase() ?? "unknown"}.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-high">
          {error instanceof ApiError && error.status === 403 ? "That needs the demo key." : error.message}
        </p>
      ) : null}
    </Card>
  );
}
