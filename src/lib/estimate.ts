/**
 * Price estimate for step 4 of New request, behind one interface so the provider can be swapped (build pack ›
 * Integrations). Today it asks the back end's /curator/estimate with every detail of the request; the result per
 * aircraft option includes the Curator's mark-up. No token is used.
 */
import { api } from "./api";
import { airportByIcao } from "./airports";

export interface EstimateInput {
  legs: { from: string; to: string; date: string; time: string }[];
  tripType: "one_way" | "round_trip" | "multi_leg";
  passengers: number;
  options: { category: string; key: string; exact: boolean }[];
  bags: { large: number; medium: number; cabin: number; soft: number };
  pets: boolean;
  weapons: boolean;
  services: string[];
  markupPct: number;
}
export interface OptionEstimate {
  letter: string;
  label: string;
  low: number | null;
  high: number | null;
  currency: string;
  /** From the standard market table (the desk's own rate table is not filled in yet) */
  indicative?: boolean;
}
export interface EstimateProvider {
  estimate(input: EstimateInput): Promise<OptionEstimate[] | null>;
}

/** The OrbAero back end as the estimate provider. Returns null when it cannot price the request yet. */
export const backendEstimate: EstimateProvider = {
  async estimate(input) {
    const first = input.legs[0];
    if (!first?.from || !first?.to) return null;
    const ap = (c: string) => airportByIcao(c);
    const multi = input.tripType === "multi_leg";
    const res = await api.curator.estimate({
      from: first.from,
      to: first.to,
      fromLat: ap(first.from)?.lat,
      fromLng: ap(first.from)?.lng,
      toLat: ap(first.to)?.lat,
      toLng: ap(first.to)?.lng,
      legs: multi
        ? JSON.stringify(
            input.legs.map((l) => ({
              from: { code: l.from, lat: ap(l.from)?.lat, lng: ap(l.from)?.lng },
              to: { code: l.to, lat: ap(l.to)?.lat, lng: ap(l.to)?.lng },
              date: l.date || undefined,
              time: l.time || undefined
            }))
          )
        : undefined,
      trip: input.tripType === "round_trip" ? "return" : input.tripType,
      date: first.date || undefined,
      pax: input.passengers || undefined,
      // Everything else in the request, for a provider that prices it
      bags: JSON.stringify(input.bags),
      pets: input.pets ? 1 : undefined,
      weapons: input.weapons ? 1 : undefined,
      services: input.services.join(",") || undefined,
      markupPct: input.markupPct,
      options: JSON.stringify(input.options.map((o) => ({ category: o.key, rule: o.exact ? "exact" : "minimum" })))
    });
    const rows: any[] = Array.isArray(res?.data?.rows) ? res.data.rows : [];
    if (!rows.length) return null;
    // Without the desk's rate table the server prices from the standard market table: still a range, marked indicative
    const indicative = Boolean(res?.data?.placeholders);
    // An "or larger" option with no row of its own (e.g. not enough seats in that category) takes the next larger one
    const ORDER = ["light", "midsize", "super-midsize", "large", "ultra-long-range"];
    const rowFor = (key: string, exact: boolean) => {
      const own = rows.find((r) => r.key === key);
      if (own || exact) return own;
      const from = ORDER.indexOf(key);
      return from === -1 ? undefined : ORDER.slice(from + 1).map((k) => rows.find((r) => r.key === k)).find(Boolean);
    };
    const currency = String(res?.data?.currency || "USD");
    const k = 1 + (Number(input.markupPct) || 0) / 100;
    return input.options.map((o, i) => {
      const row = rowFor(o.key, o.exact);
      // The flight carries the Curator's mark-up; pets, weapons and services (row.extras) do not
      const exLow = Number(row?.extras?.low) || 0;
      const exHigh = Number(row?.extras?.high) || 0;
      const low = row ? Number(row.flightLow ?? (row.low ?? row.estimate)) : NaN;
      const high = row ? Number(row.flightHigh ?? (row.high ?? row.estimate)) : NaN;
      const priced = (flight: number, extra: number) => (Number.isFinite(flight) ? Math.round((flight * k + (row?.flightLow !== undefined ? extra : 0)) / 100) * 100 : null);
      return {
        letter: "ABCD"[i],
        label: `${o.category}${o.exact ? " only" : " or larger"}`,
        low: priced(low, exLow),
        high: priced(high, exHigh),
        currency,
        indicative
      };
    });
  }
};
