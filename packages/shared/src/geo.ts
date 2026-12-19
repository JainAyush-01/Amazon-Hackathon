import type { LatLon } from "./types";

const EARTH_RADIUS_M = 6_371_008.8;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

export function distanceMeters(a: LatLon, b: LatLon): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLon = toRadians(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function distanceKm(a: LatLon, b: LatLon): number {
  return distanceMeters(a, b) / 1000;
}

export function pathLengthMeters(path: readonly LatLon[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    total += distanceMeters(path[i - 1]!, path[i]!);
  }
  return total;
}

/** The point `meters` along the path, interpolated linearly between vertices. */
export function pointAlongPath(path: readonly LatLon[], meters: number): LatLon {
  if (path.length === 0) throw new RangeError("path is empty");
  let remaining = Math.max(0, meters);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const step = distanceMeters(a, b);
    if (remaining <= step && step > 0) {
      const t = remaining / step;
      return { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t };
    }
    remaining -= step;
  }
  return path[path.length - 1]!;
}

export function pathMidpoint(path: readonly LatLon[]): LatLon {
  return pointAlongPath(path, pathLengthMeters(path) / 2);
}
