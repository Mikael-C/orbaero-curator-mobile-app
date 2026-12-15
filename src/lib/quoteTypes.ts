/** The quote as the Curator app receives it (GET /curator/quotes/:id): never buying price, company margin or operator. */
import type { Ref } from "./format";
import type { BreakdownRow, CuratorAgreement } from "@/components/curator";

export interface OptionLeg {
  n: number;
  route: string;
  date: string;
  pax: number;
  departs: string;
  arrives: string;
  dayOffset?: number;
  flightTime: string;
  minutes?: number | null;
  estimated?: boolean;
  aircraft: string;
  category: string;
  year: number | null;
  seats: number | null;
  lavatory: boolean;
  image: string;
}
export interface QuoteData {
  id: string;
  mongoId: string;
  ref: Ref;
  title: string;
  client: string;
  owner: string;
  departure: string;
  pax: number;
  expires: string;
  isExpired: boolean;
  flight: { route: string; aircraft: string; luggage: string; departs: string; arrives: string; services: string };
  legs?: { n: number; route: string; date: string; departs: string; arrives: string; pax: number; requestedPax?: number | null; aircraft: string; flightTime?: string }[];
  price: { net: number; marginPct: number; margin: number; client: number; currency: string };
  kind?: "single" | "options";
  options?: {
    letter: string;
    aircraft: string;
    category: string;
    year: number | null;
    seats: number | null;
    lavatory: boolean;
    image: string;
    sameAircraft: boolean;
    legs: { legNo: number; aircraft: string; category: string }[];
    clientTotal: number;
    curatorMarkup: number;
    currency: string;
    recommended: boolean;
    closed: boolean;
    aircraftText?: string;
    legPlan?: OptionLeg[];
  }[];
  chosenOption?: string | null;
  versions: { label: string; text: string; when: string; id: string }[];
  state: {
    confirmedAt: string | null;
    booked: boolean;
    tripHref: string | null;
    isLatest: boolean;
    latestHref: string;
    changesUsed: number;
    freeChangesLeft: number;
    recheck?: "pending" | "available" | "not_available" | null;
    agreementSent?: boolean;
    declined?: { at: string; reason: string; note: string; by: string } | null;
    signPath?: string | null;
  };
  agreement?: CuratorAgreement | null;
  breakdown?: BreakdownRow[] | null;
}

export type QuoteOption = NonNullable<QuoteData["options"]>[number];

/** "1 h 03" from the minutes of every leg ("" when none is known). */
export const totalFlying = (legs: OptionLeg[]) => {
  const m = legs.reduce((a, l) => a + (Number(l.minutes) || 0), 0);
  if (!m) return "";
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
};

/** The photo of an option: its own, or the first leg that has one. */
export const optionPhoto = (o: QuoteOption) => o.image || o.legPlan?.find((l) => l.image)?.image || "";

/** "Mid-Size · built 2016 · 8 seats · enclosed lavatory", or how many aircraft when the legs differ. */
export function optionSpecs(o: QuoteOption): string {
  const plan = o.legPlan || [];
  const names = new Set(plan.map((l) => l.aircraft).filter(Boolean));
  if (plan.length > 1 && names.size > 1) return `${names.size} aircraft · ${totalFlying(plan) ? `${totalFlying(plan)} flying in all` : "one per leg"}`;
  const first = plan[0];
  const year = first?.year || o.year;
  const seats = first?.seats || o.seats;
  return [first?.category || o.category, year ? `built ${year}` : "", seats ? `${seats} seats` : "", o.lavatory ? "enclosed lavatory" : "no lavatory"].filter(Boolean).join(" · ");
}

export const optionTitle = (o: QuoteOption) => o.aircraftText || (o.sameAircraft ? [o.aircraft, o.year].filter(Boolean).join(" · ") : o.legs.map((l) => `Leg ${l.legNo}: ${l.aircraft}`).join(" · "));
