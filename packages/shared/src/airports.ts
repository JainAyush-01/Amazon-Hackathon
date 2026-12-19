import { distanceKm } from "./geo";
import type { LatLon, LocalizedText } from "./types";

export interface Airport {
  icao: string;
  name: LocalizedText;
  location: LatLon;
}

export const AIRPORT_MAX_DISTANCE_KM = 25;

/** Fog-belt airports that publish METARs. Positions from the aviationweather.gov station list. */
export const AIRPORTS: readonly Airport[] = [
  { icao: "VILK", name: { en: "Lucknow", hi: "लखनऊ" }, location: { lat: 26.761, lon: 80.889 } },
  { icao: "VIDP", name: { en: "Delhi", hi: "दिल्ली" }, location: { lat: 28.567, lon: 77.117 } },
  { icao: "VIDX", name: { en: "Hindon", hi: "हिंडन" }, location: { lat: 28.708, lon: 77.359 } },
  { icao: "VIAR", name: { en: "Amritsar", hi: "अमृतसर" }, location: { lat: 31.707, lon: 74.801 } },
  { icao: "VIBT", name: { en: "Bathinda", hi: "बठिंडा" }, location: { lat: 30.269, lon: 74.757 } },
  { icao: "VILD", name: { en: "Ludhiana", hi: "लुधियाना" }, location: { lat: 30.855, lon: 75.953 } },
  { icao: "VICG", name: { en: "Chandigarh", hi: "चंडीगढ़" }, location: { lat: 30.677, lon: 76.789 } },
  { icao: "VIDN", name: { en: "Dehradun", hi: "देहरादून" }, location: { lat: 30.19, lon: 78.18 } },
  { icao: "VIAG", name: { en: "Agra", hi: "आगरा" }, location: { lat: 27.156, lon: 77.961 } },
  { icao: "VIBY", name: { en: "Bareilly", hi: "बरेली" }, location: { lat: 28.421, lon: 79.452 } },
  { icao: "VIGR", name: { en: "Gwalior", hi: "ग्वालियर" }, location: { lat: 26.293, lon: 78.228 } },
  { icao: "VIJP", name: { en: "Jaipur", hi: "जयपुर" }, location: { lat: 26.824, lon: 75.812 } },
  { icao: "VEAB", name: { en: "Prayagraj", hi: "प्रयागराज" }, location: { lat: 25.441, lon: 81.735 } },
  { icao: "VEAY", name: { en: "Ayodhya", hi: "अयोध्या" }, location: { lat: 26.7484, lon: 82.1624 } },
  { icao: "VEBN", name: { en: "Varanasi", hi: "वाराणसी" }, location: { lat: 25.452, lon: 82.859 } },
  { icao: "VEGK", name: { en: "Gorakhpur", hi: "गोरखपुर" }, location: { lat: 26.74, lon: 83.451 } },
  { icao: "VEGY", name: { en: "Gaya", hi: "गया" }, location: { lat: 24.744, lon: 84.951 } },
  { icao: "VEPT", name: { en: "Patna", hi: "पटना" }, location: { lat: 25.591, lon: 85.088 } },
];

export interface NearestAirport {
  airport: Airport;
  distanceKm: number;
}

export function findAirport(icao: string): Airport | undefined {
  return AIRPORTS.find((airport) => airport.icao === icao);
}

/** The closest airport within `maxDistanceKm`, or null when none is that close. */
export function nearestAirport(
  point: LatLon,
  maxDistanceKm: number = AIRPORT_MAX_DISTANCE_KM,
): NearestAirport | null {
  let best: NearestAirport | null = null;
  for (const airport of AIRPORTS) {
    const km = distanceKm(point, airport.location);
    if (km <= maxDistanceKm && (best === null || km < best.distanceKm)) {
      best = { airport, distanceKm: km };
    }
  }
  return best;
}
