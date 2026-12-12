/** Money, dates and document references, written the same way as in the web Curator portal. */

export interface Ref {
  prefix: string;
  token: string;
  suffix?: string;
}

export const refText = (r?: Ref | null) => (r && r.token ? `${r.prefix ? `${r.prefix}-` : ""}${r.token}${r.suffix || ""}` : "");

/** "TRI-FE1234-002" → { prefix: "TRI", token: "FE1234", suffix: "-002" } */
export const parseRef = (s: string): Ref | null => {
  const m = String(s || "").match(/^([A-Z]+)-([A-Z]{2}\d{3,6})((?:-\d+)*)$/i);
  return m ? { prefix: m[1].toUpperCase(), token: m[2].toUpperCase(), suffix: m[3] } : null;
};

const SYMBOL: Record<string, string> = { EUR: "€", USD: "$", GBP: "£", CHF: "CHF" };
/** "€13,450" (symbols sit against the amount; codes such as CHF keep a space) */
export const money = (n: number | null | undefined, currency = "EUR", decimals = 0) => {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "—";
  const sym = SYMBOL[currency] || currency;
  const num = Math.abs(Number(n)).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${Number(n) < 0 ? "−" : ""}${sym}${sym.length > 1 ? " " : ""}${num}`;
};

/** "€12.2k" for compact places such as the quote journey */
export const moneyShort = (n: number | null | undefined, currency = "EUR") => {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "—";
  const v = Number(n);
  const sym = SYMBOL[currency] || currency;
  return Math.abs(v) >= 1000 ? `${sym}${(v / 1000).toFixed(1)}k` : `${sym}${Math.round(v)}`;
};

/** Card price = bank transfer price + 3 %, rounded up to the next 100 (business rules › Payment). */
export const cardPriceOf = (transfer: number) => Math.ceil((Number(transfer) * 1.03) / 100) * 100;

/** Token prices (business rules): used when the server does not send its own list. */
export const TOKEN_BUNDLES = [
  { tokens: 1, price: 10, savePct: 0 },
  { tokens: 15, price: 135, savePct: 10 },
  { tokens: 25, price: 210, savePct: 16 },
  { tokens: 50, price: 375, savePct: 25 }
];

const asDate = (v?: string | null) => {
  if (!v) return null;
  const d = new Date(v.length === 10 ? `${v}T12:00:00` : v);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** "4 Dec 2026" */
export const dayText = (v?: string | null) => {
  const d = asDate(v);
  return d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : v || "";
};
/** "Fri 04 Dec" */
export const dayShort = (v?: string | null) => {
  const d = asDate(v);
  return d ? d.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" }) : v || "";
};
/** "4 Dec 14:05" */
export const stamp = (v?: string | null) => {
  const d = asDate(v);
  return d ? `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : "";
};
/** Today: "14:05"; else "4 Dec 14:05" */
export const when = (v?: string | null) => {
  const d = asDate(v);
  if (!d) return "";
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} ${time}`;
};
/** "Today", "Yesterday", "Fri 4 December" */
export const dayLabel = (v?: string | null) => {
  const d = asDate(v);
  if (!d) return "";
  const today = new Date();
  const y = new Date(today);
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long" });
};

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || "").trim());

/** First, middle and last name (the web forms' NameFields). */
export interface NameParts {
  first: string;
  middle: string;
  last: string;
}
const clean = (v?: string) => String(v || "").replace(/\s+/g, " ").trim();
export const joinName = (n: Partial<NameParts>) => [clean(n.first), clean(n.middle), clean(n.last)].filter(Boolean).join(" ");
export const nameOk = (n: Partial<NameParts>) => clean(n.first).length > 0 && clean(n.last).length > 0;
export function splitFullName(full: string): NameParts {
  const words = clean(full).split(" ").filter(Boolean);
  if (words.length === 0) return { first: "", middle: "", last: "" };
  if (words.length === 1) return { first: words[0], middle: "", last: "" };
  let lastStart = words.length - 1;
  while (lastStart > 1 && /^(van|von|de|der|den|del|da|di|du|la|le|al|el|bin|ibn|ten|ter)$/i.test(words[lastStart - 1])) lastStart -= 1;
  return { first: words[0], middle: words.slice(1, lastStart).join(" "), last: words.slice(lastStart).join(" ") };
}

/** Curator mark-up cap: up to 12 % unless admin overrides. */
export const CURATOR_RATE_CAP = 12;

export const DECLINE_REASONS = [
  "Price too high",
  "Found another operator",
  "Dates or plans changed",
  "Trip no longer needed",
  "Aircraft not suitable",
  "No answer from the client",
  "Other"
];

export const CANCEL_REASONS = [
  "Client changed plans",
  "Trip no longer needed",
  "Dates changed",
  "Found another option",
  "Price",
  "Health or emergency",
  "Weather or operational",
  "Aircraft or operator issue",
  "Payment not received",
  "Other"
];
