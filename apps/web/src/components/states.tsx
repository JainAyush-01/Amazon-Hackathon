import { CircleAlert, LoaderCircle } from "lucide-react";
import { ApiError } from "../lib/api";
import { Button } from "./ui";

export function Loading({ label }: { label: string }) {
  return (
    <p className="flex items-center gap-2 p-6 text-sm text-ink-soft" role="status">
      <LoaderCircle className="size-4 animate-spin" aria-hidden />
      {label}
    </p>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const notSeeded = error instanceof ApiError && error.code === "NOT_SEEDED";
  const message = error instanceof Error ? error.message : "Something went wrong.";
  return (
    <div className="m-4 flex flex-col items-start gap-3 rounded-xl border border-high/30 bg-high-soft p-4 text-sm text-high" role="alert">
      <p className="flex items-center gap-2 font-semibold">
        <CircleAlert className="size-4" aria-hidden />
        {notSeeded ? "The demo data has not been loaded on this server yet." : "The board could not be loaded."}
      </p>
      <p className="text-ink">{message}</p>
      {onRetry ? (
        <Button onClick={onRetry} variant="secondary">
          Try again
        </Button>
      ) : null}
    </div>
  );
}
