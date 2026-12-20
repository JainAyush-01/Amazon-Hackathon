import { RISK_LEVELS, type BoardResponse } from "@raahrakshak/shared";
import { Fragment } from "react";
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip } from "react-leaflet";
import { LEVEL_STYLE } from "../../lib/styles";
import { riskFor } from "./summary";

type LatLngTuple = [number, number];

export function RouteMap({
  board,
  selectedSegmentId,
  onSelectSegment,
}: {
  board: BoardResponse;
  selectedSegmentId: string | null;
  onSelectSegment: (segmentId: string) => void;
}) {
  const points = board.segments.flatMap((segment) => segment.path);
  const lats = points.map((point) => point.lat);
  const lons = points.map((point) => point.lon);
  const bounds: [LatLngTuple, LatLngTuple] = [
    [Math.min(...lats), Math.min(...lons)],
    [Math.max(...lats), Math.max(...lons)],
  ];

  return (
    <MapContainer bounds={bounds} boundsOptions={{ padding: [36, 36] }} scrollWheelZoom={false} className="h-80 w-full lg:h-[460px]">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {board.segments.map((segment) => {
        const risk = riskFor(board, segment.segmentId);
        const style = LEVEL_STYLE[risk?.level ?? "UNKNOWN"];
        const selected = segment.segmentId === selectedSegmentId;
        const positions = segment.path.map((point): LatLngTuple => [point.lat, point.lon]);
        return (
          <Fragment key={segment.segmentId}>
            {selected ? (
              <Polyline positions={positions} interactive={false} pathOptions={{ color: "#13233a", weight: 15, opacity: 0.3 }} />
            ) : null}
            <Polyline
              positions={positions}
              pathOptions={{ color: style.line, weight: selected ? 8 : 6, opacity: 0.95, lineCap: "round", dashArray: style.dash ?? "" }}
              eventHandlers={{ click: () => onSelectSegment(segment.segmentId) }}
            >
              <Tooltip sticky>
                {segment.name.en}: {style.label}
                {risk?.score !== undefined && risk.score !== null ? ` (${risk.score})` : ""}
              </Tooltip>
            </Polyline>
          </Fragment>
        );
      })}
      {board.routes.map((route) => (
        <CircleMarker
          key={route.routeId}
          center={[route.depot.lat, route.depot.lon]}
          radius={6}
          pathOptions={{ color: "#13233a", weight: 2, fillColor: "#13233a", fillOpacity: 1 }}
        >
          <Tooltip permanent direction="left" offset={[-8, 0]}>
            Bus {route.routeNumber} depot
          </Tooltip>
        </CircleMarker>
      ))}
      <CircleMarker
        center={[board.school.location.lat, board.school.location.lon]}
        radius={8}
        pathOptions={{ color: "#13233a", weight: 3, fillColor: "#ffffff", fillOpacity: 1 }}
      >
        <Tooltip permanent direction="left" offset={[-10, 0]}>
          {board.school.name.en}
        </Tooltip>
      </CircleMarker>
    </MapContainer>
  );
}

export function MapLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 px-4 py-3 text-xs text-ink-soft" aria-label="Map legend">
      {RISK_LEVELS.map((level) => {
        const style = LEVEL_STYLE[level];
        return (
          <li key={level} className="flex items-center gap-1.5">
            <svg width="28" height="8" aria-hidden>
              <line x1="2" y1="4" x2="26" y2="4" stroke={style.line} strokeWidth="5" strokeLinecap="round" strokeDasharray={style.dash} />
            </svg>
            {style.label}
          </li>
        );
      })}
      <li>Stretches shared by both routes are drawn once.</li>
    </ul>
  );
}
