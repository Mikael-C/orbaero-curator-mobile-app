/**
 * Patron referral view data. Uses the back end's Patron summary when it has one (build pack › Data changes), and
 * the existing introductions list until then.
 */
import { api } from "./api";
import { webLink } from "./config";

/** The scan landing page a Patron code opens: the web app's card scan page (/scan/{code}; /c/{code} forwards there). */
export const landingUrl = (code: string) => (code ? webLink(`/scan/${encodeURIComponent(code)}`) : "");

export interface Introduction {
  id: string;
  client: string;
  at: string;
  stage: "With the desk" | "Booked" | "Earned" | "Closed";
  detail: string;
}
export interface PatronData {
  code: string;
  feePct: number;
  status: "active" | "pending";
  allocated: number | null;
  pending: number | null;
  paid: number | null;
  credit: number | null;
  currency: string;
  preference: "bank_transfer" | "flight_credit";
  introductions: Introduction[];
  flights: { ref: string; client: string; date: string; amount: number; status: string }[];
  walletPassUrl: string;
  agreement: string;
  summaryAvailable: boolean;
}

const stageOf = (s: string): Introduction["stage"] => {
  const v = String(s || "").toLowerCase();
  if (/earned|flown|paid|allocated/.test(v)) return "Earned";
  if (/booked|trip|confirmed/.test(v)) return "Booked";
  if (/closed|lost|declined/.test(v)) return "Closed";
  return "With the desk";
};

export async function loadPatron(): Promise<PatronData> {
  const [summary, intro] = await Promise.allSettled([api.curator.patron(), api.curator.introductions()]);
  const s: any = summary.status === "fulfilled" ? summary.value?.data || {} : null;
  const i: any = intro.status === "fulfilled" ? intro.value?.data || {} : {};
  if (!s && intro.status === "rejected") throw intro.reason;
  const scans: any[] = Array.isArray(s?.introductions) ? s.introductions : Array.isArray(i?.scans) ? i.scans : [];
  const num = (v: any) => (v === undefined || v === null || v === "" ? null : Number(v));
  return {
    code: String(s?.referralCode || s?.code || i?.code || ""),
    feePct: Number(s?.feePct ?? s?.patronFeePct ?? 3),
    status: s?.status === "pending" ? "pending" : "active",
    allocated: num(s?.allocated),
    pending: num(s?.pending),
    paid: num(s?.paid),
    credit: num(s?.credit ?? s?.flightCredit),
    currency: String(s?.currency || "EUR"),
    preference: s?.payoutPreference === "flight_credit" ? "flight_credit" : "bank_transfer",
    introductions: scans.map((x) => ({
      id: String(x.id || x.requestRef || x.at),
      client: String(x.client || x.name || "Client"),
      at: String(x.at || x.createdAt || ""),
      stage: stageOf(x.stage || x.status),
      detail: String(x.requestRef || x.need || "")
    })),
    flights: Array.isArray(s?.flights) ? s.flights : [],
    walletPassUrl: String(s?.walletPassUrl || ""),
    agreement: String(s?.agreement || ""),
    summaryAvailable: Boolean(s)
  };
}
