/**
 * Builds the demo road geometry: two school-bus routes on real roads south-west of Lucknow airport
 * that share the Kanpur Road canal-bridge stretch. The school itself is fictional.
 *
 *   npm run demo:geometry
 */
import { writeFileSync } from "node:fs";
import type { DemoGeometry } from "../packages/shared/src/demo/fixture-types";
import { distanceMeters, pathLengthMeters, pointAlongPath } from "../packages/shared/src/geo";
import type { LatLon } from "../packages/shared/src/types";
import { fetchJson, sleep, toCompactJson } from "./lib/http";

const OUTPUT = new URL("../packages/shared/src/demo/geometry.generated.ts", import.meta.url);

const SCHOOL_WAYPOINT: LatLon = { lat: 26.7575, lon: 80.8705 };
const ROUTE_1_START: LatLon = { lat: 26.71, lon: 80.836 };
const ROUTE_2_START: LatLon = { lat: 26.733, lon: 80.84 };
/** Kanpur-Lucknow Road crosses two canals here (OpenStreetMap ways 1557263945 and 1557263947). */
const CANAL_BRIDGES: LatLon[] = [
  { lat: 26.7417, lon: 80.85969 },
  { lat: 26.74576, lon: 80.86225 },
];

const ROUTE_1_SPLIT_M = 1700;
const BRIDGE_TAIL_M = 150;
const SIMPLIFY_TOLERANCE_M = 5;

interface OsrmResponse {
  code: string;
  routes: { geometry: { coordinates: [number, number][] } }[];
}

async function drivingPath(from: LatLon, to: LatLon): Promise<LatLon[]> {
  const url = `https://router.project-osrm.org/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson`;
  const body = await fetchJson<OsrmResponse>(url);
  const route = body.routes[0];
  if (body.code !== "Ok" || !route) throw new Error(`OSRM returned ${body.code}`);
  return route.geometry.coordinates.map(([lon, lat]) => ({ lat, lon }));
}

function toLocal(point: LatLon, origin: LatLon) {
  const metersPerDegLon = 111_320 * Math.cos((origin.lat * Math.PI) / 180);
  return { x: (point.lon - origin.lon) * metersPerDegLon, y: (point.lat - origin.lat) * 110_574 };
}

interface Projection {
  index: number;
  along: number;
  offset: number;
  point: LatLon;
}

function projectOnSegment(a: LatLon, b: LatLon, target: LatLon) {
  const pa = toLocal(a, target);
  const pb = toLocal(b, target);
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.min(1, Math.max(0, -(pa.x * dx + pa.y * dy) / lengthSq));
  const point = { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t };
  return { t, point, offset: distanceMeters(point, target) };
}

/** Projections of `target` onto each piece of the path, in driving order. */
function* projections(path: LatLon[], target: LatLon): Generator<Projection> {
  let along = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const step = distanceMeters(a, b);
    const { t, point, offset } = projectOnSegment(a, b, target);
    yield { index: i - 1, along: along + t * step, offset, point };
    along += step;
  }
}

function closest(path: LatLon[], target: LatLon): Projection {
  let best: Projection | null = null;
  for (const p of projections(path, target)) if (!best || p.offset < best.offset) best = p;
  if (!best) throw new Error("path too short");
  return best;
}

function firstWithin(path: LatLon[], target: LatLon, meters: number): Projection {
  for (const p of projections(path, target)) if (p.offset <= meters) return p;
  throw new Error(`path never comes within ${meters} m of ${target.lat},${target.lon}`);
}

function slicePath(path: LatLon[], fromM: number, toM: number): LatLon[] {
  const out: LatLon[] = [pointAlongPath(path, fromM)];
  let along = 0;
  for (let i = 1; i < path.length; i++) {
    along += distanceMeters(path[i - 1]!, path[i]!);
    if (along > fromM && along < toM) out.push(path[i]!);
  }
  out.push(pointAlongPath(path, toM));
  return out;
}

function simplify(path: LatLon[], tolerance: number): LatLon[] {
  if (path.length <= 2) return path;
  const first = path[0]!;
  const last = path[path.length - 1]!;
  let worst = 0;
  let worstIndex = 0;
  for (let i = 1; i < path.length - 1; i++) {
    const { offset } = projectOnSegment(first, last, path[i]!);
    if (offset > worst) {
      worst = offset;
      worstIndex = i;
    }
  }
  if (worst <= tolerance) return [first, last];
  return [
    ...simplify(path.slice(0, worstIndex + 1), tolerance).slice(0, -1),
    ...simplify(path.slice(worstIndex), tolerance),
  ];
}

const round = (point: LatLon): LatLon => ({
  lat: Math.round(point.lat * 1e5) / 1e5,
  lon: Math.round(point.lon * 1e5) / 1e5,
});

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`Geometry check failed: ${message}`);
}

const rawRoute1 = await drivingPath(ROUTE_1_START, SCHOOL_WAYPOINT);
await sleep(1100);
const rawRoute2 = await drivingPath(ROUTE_2_START, SCHOOL_WAYPOINT);

// On the divided road OSRM drives past the gate to turn round; Route 1 stops where it first reaches the school.
const gate = firstWithin(rawRoute1, SCHOOL_WAYPOINT, 60);
const route1 = [...rawRoute1.slice(0, gate.index + 1), gate.point];
const route1Length = pathLengthMeters(route1);

const mergeIndex = rawRoute2.findIndex((point) => closest(route1, point).offset < 12);
check(mergeIndex > 0, "Route 2 never joins Route 1");
const merge = closest(route1, rawRoute2[mergeIndex]!);
const route2Own = [...rawRoute2.slice(0, mergeIndex), merge.point];
const route2OwnLength = pathLengthMeters(route2Own);

const bridges = CANAL_BRIDGES.map((bridge) => closest(route1, bridge));
check(bridges.every((b) => b.offset < 60), "Route 1 does not cross both canal bridges");
const bridgeEnd = Math.max(...bridges.map((b) => b.along)) + BRIDGE_TAIL_M;
check(merge.along > ROUTE_1_SPLIT_M + 300, "Route 2 joins too close to the start of Route 1");
check(bridges.every((b) => b.along > merge.along), "the canal bridges must come after the junction");
check(bridgeEnd < route1Length - 300, "the school approach is too short");

const cuts: [string, LatLon[], number, number][] = [
  ["seg-banthara", route1, 0, ROUTE_1_SPLIT_M],
  ["seg-kanpur-road", route1, ROUTE_1_SPLIT_M, merge.along],
  ["seg-canal-bridge", route1, merge.along, bridgeEnd],
  ["seg-school-approach", route1, bridgeEnd, route1Length],
  ["seg-west-colony", route2Own, 0, route2OwnLength / 2],
  ["seg-link-road", route2Own, route2OwnLength / 2, route2OwnLength],
];

const geometry: DemoGeometry = {
  source:
    "Road geometry from OpenStreetMap (c) OpenStreetMap contributors, ODbL; routed with the OSRM demo server. Fictional school.",
  school: round(gate.point),
  depots: { "route-1": round(route1[0]!), "route-2": round(route2Own[0]!) },
  segments: cuts.map(([segmentId, path, from, to]) => ({
    segmentId,
    path: simplify(slicePath(path, from, to), SIMPLIFY_TOLERANCE_M).map(round),
  })),
};

const generatedOn = new Date().toISOString().slice(0, 10);
writeFileSync(
  OUTPUT,
  [
    `// Generated by scripts/build-demo-geometry.ts on ${generatedOn}. Do not edit by hand.`,
    `import type { DemoGeometry } from "./fixture-types";`,
    ``,
    `export const DEMO_GEOMETRY: DemoGeometry = ${toCompactJson(geometry)};`,
    ``,
  ].join("\n"),
);

console.log(`Route 1: ${(route1Length / 1000).toFixed(2)} km; Route 2 joins at ${(merge.along / 1000).toFixed(2)} km`);
for (const segment of geometry.segments) {
  console.log(`${segment.segmentId}: ${segment.path.length} points, ${Math.round(pathLengthMeters(segment.path))} m`);
}
