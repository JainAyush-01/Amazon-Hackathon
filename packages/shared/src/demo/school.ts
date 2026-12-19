import { pathLengthMeters, pathMidpoint } from "../geo";
import type { LocalizedText, Route, School, Segment } from "../types";
import { DEMO_GEOMETRY } from "./geometry.generated";

export const DEMO_SCHOOL_ID = "school-winter-demo";

/** A fictional school on real roads near Lucknow airport. Everything here is demo data. */
export const DEMO_SCHOOL: School = {
  schoolId: DEMO_SCHOOL_ID,
  name: { en: "Winter Demo School", hi: "विंटर डेमो स्कूल" },
  city: { en: "Lucknow", hi: "लखनऊ" },
  location: DEMO_GEOMETRY.school,
  isDemo: true,
};

/** The stretch both demo routes use, so one bus's report protects the other. */
export const SHARED_SEGMENT_ID = "seg-canal-bridge";

const SEGMENT_NAMES: Record<string, LocalizedText> = {
  "seg-banthara": { en: "Banthara", hi: "बंथरा" },
  "seg-kanpur-road": { en: "Kanpur Road", hi: "कानपुर रोड" },
  "seg-canal-bridge": { en: "Canal bridge", hi: "नहर पुल" },
  "seg-school-approach": { en: "School approach", hi: "स्कूल के पास" },
  "seg-west-colony": { en: "West colony", hi: "पश्चिमी कॉलोनी" },
  "seg-link-road": { en: "Link road", hi: "लिंक रोड" },
};

export const DEMO_SEGMENTS: Segment[] = DEMO_GEOMETRY.segments.map(({ segmentId, path }) => {
  const name = SEGMENT_NAMES[segmentId];
  if (!name) throw new Error(`No name for demo segment ${segmentId}`);
  return {
    segmentId,
    schoolId: DEMO_SCHOOL_ID,
    name,
    path,
    midpoint: pathMidpoint(path),
    lengthMeters: Math.round(pathLengthMeters(path)),
    isDemo: true,
  };
});

function depot(routeId: string) {
  const location = DEMO_GEOMETRY.depots[routeId];
  if (!location) throw new Error(`No depot for ${routeId}`);
  return location;
}

export const DEMO_ROUTES: Route[] = [
  {
    routeId: "route-1",
    schoolId: DEMO_SCHOOL_ID,
    routeNumber: 1,
    name: { en: "Route 1 (Banthara)", hi: "रूट 1 (बंथरा)" },
    departureTime: "05:45",
    depot: depot("route-1"),
    segmentIds: ["seg-banthara", "seg-kanpur-road", SHARED_SEGMENT_ID, "seg-school-approach"],
    driverLanguage: "hi",
    isDemo: true,
  },
  {
    routeId: "route-2",
    schoolId: DEMO_SCHOOL_ID,
    routeNumber: 2,
    name: { en: "Route 2 (West colony)", hi: "रूट 2 (पश्चिमी कॉलोनी)" },
    departureTime: "06:15",
    depot: depot("route-2"),
    segmentIds: ["seg-west-colony", "seg-link-road", SHARED_SEGMENT_ID, "seg-school-approach"],
    driverLanguage: "hi",
    isDemo: true,
  },
];

export function findDemoSegment(segmentId: string): Segment | undefined {
  return DEMO_SEGMENTS.find((segment) => segment.segmentId === segmentId);
}

export function findDemoRoute(routeId: string): Route | undefined {
  return DEMO_ROUTES.find((route) => route.routeId === routeId);
}

/** Every route that drives over the segment. */
export function routesUsingSegment(segmentId: string, routes: readonly Route[] = DEMO_ROUTES): Route[] {
  return routes.filter((route) => route.segmentIds.includes(segmentId));
}
