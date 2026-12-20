import { formatIstTime } from "@raahrakshak/shared";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { ErrorState, Loading } from "../../components/states";
import { Button, Card, cn } from "../../components/ui";
import { useBoard, useRefreshRisk } from "../../lib/queries";
import { DemoControls } from "./DemoControls";
import { MapLegend, RouteMap } from "./RouteMap";
import { RoutesPanel } from "./RoutesPanel";
import { SegmentPanel } from "./SegmentPanel";
import { SummaryCards } from "./SummaryCards";
import { summarize } from "./summary";

export function BoardPage() {
  const board = useBoard();
  const refresh = useRefreshRisk();
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);

  if (board.isPending) return <Loading label="Loading the fog board..." />;
  if (board.isError) return <ErrorState error={board.error} onRetry={() => void board.refetch()} />;

  const data = board.data;
  const summary = summarize(data);
  const failed = refresh.data?.results.filter((result) => !result.ok).length ?? 0;

  return (
    <main className="mx-auto grid max-w-7xl gap-4 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_400px]">
      <div className="min-w-0 space-y-4">
        <h1 className="sr-only">Fog board</h1>
        <SummaryCards summary={summary} />
        <Card className="overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div>
              <h2 className="font-semibold">Route map</h2>
              <p className="text-xs text-ink-soft">
                {summary.lastEvaluatedAt ? `Risk evaluated at ${formatIstTime(summary.lastEvaluatedAt)} IST.` : "Not evaluated yet."}{" "}
                Select a stretch to see why.
              </p>
            </div>
            <Button variant="primary" onClick={() => refresh.mutate()} disabled={refresh.isPending}>
              <RefreshCw className={cn("size-4", refresh.isPending && "animate-spin")} aria-hidden />
              {refresh.isPending ? "Refreshing..." : "Refresh risk"}
            </Button>
          </div>
          {refresh.error ? (
            <p role="alert" className="px-4 pb-3 text-sm text-high">
              {refresh.error.message}
            </p>
          ) : null}
          {failed > 0 ? (
            <p role="alert" className="px-4 pb-3 text-sm text-moderate">
              {failed} {failed === 1 ? "stretch" : "stretches"} could not be evaluated; their last saved risk is shown.
            </p>
          ) : null}
          <RouteMap board={data} selectedSegmentId={selectedSegmentId} onSelectSegment={setSelectedSegmentId} />
          <MapLegend />
        </Card>
      </div>
      <div className="min-w-0 space-y-4">
        {selectedSegmentId ? (
          <SegmentPanel board={data} segmentId={selectedSegmentId} />
        ) : (
          <Card>
            <p className="text-sm text-ink-soft">
              Select a stretch on the map or in a route below to see its score and every reason behind it, each with its source
              and age.
            </p>
          </Card>
        )}
        <RoutesPanel board={data} selectedSegmentId={selectedSegmentId} onSelectSegment={setSelectedSegmentId} />
        <DemoControls clock={data.clock} />
      </div>
    </main>
  );
}
