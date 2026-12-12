/** Airport codes and city names from route texts the back end sends ("Lagos (DNMM) → Enugu (DNEN)"). */
import { airportByIcao } from "./airports";
import { routeCodes } from "./status";

export interface Place {
  code: string;
  city: string;
}

/** The stops of a route in order, each with its ICAO code and city name. */
export function placesOf(route: string): Place[] {
  const text = String(route || "");
  const named = [...text.matchAll(/([^()→⇄–\-,·]+?)\s*\(([A-Z0-9]{4})\)/g)].map((m) => ({ city: m[1].trim(), code: m[2] }));
  if (named.length) return dedupe(named);
  const codes = routeCodes(text);
  if (codes.length) return codes.map((code) => ({ code, city: cityName(code) }));
  return text
    .split(/\s*(?:→|⇄|–|->|—)\s*/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((city) => ({ code: city.slice(0, 4).toUpperCase(), city }));
}

const dedupe = (list: Place[]) => list.filter((x, i) => i === 0 || x.code !== list[i - 1].code);

export function cityName(code: string) {
  const a = airportByIcao(code);
  return a ? (a.city || a.name || "").split(/[\/,(]/)[0].trim() : "";
}

/** "Lagos ⇄ Enugu" for a round trip, "Nice → Munich → Paris" otherwise. */
export function routeTitle(route: string, useCodes = false): string {
  const ps = placesOf(route);
  if (!ps.length) return route || "—";
  const label = (x: Place) => (useCodes ? x.code : x.city || x.code);
  if (ps.length === 3 && ps[0].code === ps[2].code) return `${label(ps[0])} ⇄ ${label(ps[1])}`;
  return ps.map(label).join(" → ");
}
