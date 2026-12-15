/**
 * How the backend's request, quote and trip states read in the app: one word and one StatusChip kind each
 * (status is never shown by colour alone).
 */
import type { StatusKind } from "@/components/ui";
import type { Ref } from "./format";

export type FilterKey = "all" | "waiting" | "quoted" | "confirmed" | "expired";

export interface RequestRow {
  id: string;
  kind: "request" | "quote" | "trip";
  ref: Ref;
  client: string;
  route: string;
  flight: string;
  flightAt: string | null;
  status: Exclude<FilterKey, "all">;
  statusLabel: string;
  statusRef?: Ref;
  clientPrice: number | null;
  currency: string;
  expires: string | null;
  action: { label: string; href?: string; message?: boolean } | null;
  createdAt: string;
  requestId: string | null;
  threadKey?: string | null;
  unread?: number;
  deal?: { state: string; quoteId?: string; agreementRef?: Ref };
  canConfirm?: boolean;
  canUploadSigned?: boolean;
  options?: number;
  tokens?: number;
  legs?: number;
  passengers?: number;
  category?: string;
  versions?: { v: string; amount: number | null; currency?: string }[];
  tripToken?: string | null;
}

export interface TripRow {
  token: string;
  ref: Ref;
  title: string;
  client: string;
  route: string;
  flight: string;
  flightAt?: string | null;
  departure?: string | null;
  status: "Booked" | "Paid" | "Flown" | "Cancelled";
  price: number;
  currency: string;
  open: number | null;
  missingPassports: number;
  threadKey?: string;
  unread?: number;
  aircraft?: string;
  passengers?: number;
  commission?: number | null;
  commissionPaid?: boolean;
}

/**
 * A trip is booked only once the charter agreement is signed and the desk has confirmed it. Until then the
 * client's acceptance, the availability check, the agreement and the signed copy all stay on the quote.
 */
export function isBookedRow(row: Pick<RequestRow, "kind" | "deal">): boolean {
  return row.kind === "trip" || row.deal?.state === "booked";
}

/** Status word and chip kind for a request card. */
export function requestStatus(row: RequestRow): { label: string; kind: StatusKind } {
  const opts = row.options || 0;
  const state = row.deal?.state || "";
  if (isBookedRow(row)) return { label: "Booked", kind: "booked" };
  if (state === "agreement_sent") return { label: "Agreement ready", kind: "action" };
  if (state === "signed_uploaded") return { label: "Signed · desk confirming", kind: "waiting" };
  if (state === "confirmed" || state === "rechecking") return { label: "Availability check", kind: "waiting" };
  if (row.status === "confirmed") return { label: "Client accepted", kind: "waiting" };
  if (row.status === "quoted") return { label: opts > 1 ? `${opts} options · choose` : "Quote ready", kind: "quote" };
  if (row.status === "expired") return { label: "Expired", kind: "locked" };
  return { label: "Waiting for quote", kind: "waiting" };
}

/** Status word and chip kind for a trip. */
export function tripStatus(t: { status: string; open?: number | null; missingPassports?: number }): { label: string; kind: StatusKind } {
  if (t.status === "Cancelled") return { label: "Cancelled", kind: "locked" };
  if (t.status === "Flown") return { label: "Flown", kind: "done" };
  if ((t.missingPassports || 0) > 0 || (t.open || 0) > 0) return { label: "Action needed", kind: "action" };
  if (t.status === "Paid") return { label: "Paid", kind: "booked" };
  return { label: "Booked", kind: "booked" };
}

/** ICAO codes in a route text ("Lagos (DNMM) → Enugu (DNEN)" or "DNMM–DNEN") in order. */
export function routeCodes(route: string): string[] {
  const codes = String(route || "").match(/\b[A-Z0-9]{4}\b/g) || [];
  const out: string[] = [];
  codes.forEach((c) => {
    if (/^\d{4}$/.test(c)) return;
    if (out[out.length - 1] !== c) out.push(c);
  });
  return out;
}

/** True for a round trip written as A → B → A. */
export const isRoundTrip = (codes: string[]) => codes.length === 3 && codes[0] === codes[2];
