const STATUTE_MILE_M = 1609.344;
const TEN_KM_OR_MORE = 10_000;

/**
 * Prevailing visibility in metres from a raw METAR, or null when the report has none.
 * Handles the metric group used in India ("0050", "9999"), CAVOK and statute miles ("1/2SM").
 */
export function parseMetarVisibilityMeters(raw: string): number | null {
  const tokens = raw.trim().replace(/=$/, "").split(/\s+/);
  let i = 0;
  if (tokens[i] === "METAR" || tokens[i] === "SPECI") i++;
  if (/^[A-Z][A-Z0-9]{3}$/.test(tokens[i] ?? "")) i++;
  if (/^\d{6}Z$/.test(tokens[i] ?? "")) i++;
  while (tokens[i] === "AUTO" || tokens[i] === "COR") i++;
  if (tokens[i] === "NIL") return null;
  if (/^(VRB|\d{3})\d{2,3}(G\d{2,3})?(KT|MPS|KMH)$/.test(tokens[i] ?? "")) i++;
  if (/^\d{3}V\d{3}$/.test(tokens[i] ?? "")) i++;

  const token = tokens[i];
  if (token === undefined) return null;
  if (token === "CAVOK") return TEN_KM_OR_MORE;

  const metric = /^(\d{4})(NDV)?$/.exec(token);
  if (metric) {
    const meters = Number(metric[1]);
    return meters >= 9999 ? TEN_KM_OR_MORE : meters;
  }

  const miles = parseStatuteMiles(token, tokens[i + 1]);
  return miles === null ? null : Math.round(miles * STATUTE_MILE_M);
}

function parseStatuteMiles(token: string, next: string | undefined): number | null {
  const fraction = /^[MP]?(\d+)(?:\/(\d+))?SM$/.exec(token);
  if (fraction) {
    const whole = Number(fraction[1]);
    return fraction[2] ? whole / Number(fraction[2]) : whole;
  }
  if (/^\d+$/.test(token) && next) {
    const rest = /^(\d+)\/(\d+)SM$/.exec(next);
    if (rest) return Number(token) + Number(rest[1]) / Number(rest[2]);
  }
  return null;
}
