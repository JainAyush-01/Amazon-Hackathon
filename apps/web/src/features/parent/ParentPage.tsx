import { formatIstTime, type Language } from "@raahrakshak/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Volume2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { StatusBadge } from "../../components/badges";
import { ErrorState, Loading } from "../../components/states";
import { Button, Card } from "../../components/ui";
import { ApiError, api } from "../../lib/api";
import { useBoard } from "../../lib/queries";
import { VoicePlayer } from "../../lib/voice-player";

export function ParentPage() {
  const params = useParams();
  const busNumber = params.busNumber === undefined ? null : Number(params.busNumber);
  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 py-4">
      <h1 className="text-xl font-bold">
        Bus status{" "}
        <span lang="hi" className="font-normal text-ink-soft">
          बस की स्थिति
        </span>
      </h1>
      <BusPicker current={busNumber} />
      {busNumber === null ? null : <BusStatus key={busNumber} busNumber={busNumber} />}
      <p className="text-sm text-ink-soft">
        Status updates only; this is not live bus tracking.{" "}
        <span lang="hi">यह केवल बस की स्थिति है, लाइव लोकेशन नहीं।</span>
      </p>
    </main>
  );
}

function BusPicker({ current }: { current: number | null }) {
  const navigate = useNavigate();
  const board = useBoard();
  const [value, setValue] = useState(current === null || Number.isNaN(current) ? "" : String(current));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (value.trim()) void navigate(`/parent/${encodeURIComponent(value.trim())}`);
  };

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <label className="text-sm">
        <span className="block text-xs font-semibold">
          Bus number <span lang="hi">· बस नंबर</span>
        </span>
        <input
          inputMode="numeric"
          className="mt-1 w-28 rounded-lg border border-line bg-white px-2 py-1.5"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      <Button type="submit" variant="primary">
        Show
      </Button>
      {board.data?.routes.map((route) => (
        <Button key={route.routeId} variant="ghost" onClick={() => void navigate(`/parent/${route.routeNumber}`)}>
          Bus {route.routeNumber}
        </Button>
      ))}
    </form>
  );
}

function BusStatus({ busNumber }: { busNumber: number }) {
  const valid = Number.isInteger(busNumber) && busNumber > 0;
  const status = useQuery({
    queryKey: ["parent", busNumber],
    queryFn: () => api.parentStatus(busNumber),
    enabled: valid,
    refetchInterval: 30_000,
    retry: false,
  });
  const [player] = useState(() => new VoicePlayer());
  const listen = useMutation({
    mutationFn: async ({ language, unlocked }: { language: Language; unlocked: Promise<void> }) => {
      const clip = await api.parentAudio(busNumber, language);
      await unlocked;
      await player.play(clip.url);
    },
  });
  // The unlock runs inside the tap itself, which browsers require before playing sound.
  const speak = (language: Language) => listen.mutate({ language, unlocked: player.unlock() });

  if (!valid) {
    return (
      <p role="alert" className="rounded-xl bg-high-soft p-3 text-sm text-high">
        Enter a bus number, such as 1 or 2.
      </p>
    );
  }
  if (status.isPending) return <Loading label="Loading the bus status..." />;
  if (status.isError) {
    if (status.error instanceof ApiError && status.error.status === 404) {
      return (
        <p role="alert" className="rounded-xl bg-high-soft p-3 text-sm text-high">
          There is no bus {busNumber} at this school.
        </p>
      );
    }
    return <ErrorState error={status.error} onRetry={() => void status.refetch()} />;
  }

  const data = status.data;
  return (
    <Card>
      <p className="text-sm text-ink-soft">
        {data.schoolName.en} · <span lang="hi">{data.schoolName.hi}</span>
      </p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-bold">
          Bus {data.busNumber}{" "}
          <span lang="hi" className="font-normal text-ink-soft">
            बस {data.busNumber}
          </span>
        </h2>
        <StatusBadge status={data.status} />
      </div>
      <p lang="hi" className="mt-3 text-xl font-semibold">
        {data.message.hi}
      </p>
      <p className="mt-1">{data.message.en}</p>
      <p className="mt-2 text-xs text-ink-soft">
        {data.status.updatedAt ? `Updated at ${formatIstTime(data.status.updatedAt)} IST.` : "No change announced yet."}
        {data.clock.mode === "REPLAY" ? " Demo replay of 18 December 2026." : ""}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" disabled={listen.isPending} onClick={() => speak("hi")}>
          <Volume2 className="size-4" aria-hidden />
          Listen in Hindi <span lang="hi">· हिन्दी में सुनें</span>
        </Button>
        <Button disabled={listen.isPending} onClick={() => speak("en")}>
          Listen in English
        </Button>
      </div>
      {listen.isPending ? (
        <p role="status" className="mt-2 text-sm">
          Playing...
        </p>
      ) : null}
      {listen.error ? (
        <p role="alert" className="mt-2 text-sm text-high">
          {listen.error.message}
        </p>
      ) : null}
    </Card>
  );
}
