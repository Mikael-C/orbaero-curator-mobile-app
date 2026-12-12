/**
 * The Desk inbox (screen 05): one conversation per request or trip, grouped by client. The back end sends the
 * messages tagged with their request or trip; the client, route and status come from the request and trip lists.
 */
import type { ThreadMessage, ThreadTopic } from "./api";
import { refText } from "./format";
import { requestStatus, tripStatus, type RequestRow, type TripRow } from "./status";
import type { StatusKind } from "@/components/ui";

export interface Thread {
  key: string;
  type: "Requests" | "Trips" | "General";
  ref: string;
  client: string;
  route: string;
  status: string;
  kind: StatusKind;
  last: ThreadMessage | null;
  lastAt: number;
  unread: number;
  href: string;
  trip?: TripRow;
  request?: RequestRow;
}

const DAY = 24 * 3600 * 1000;

export function buildThreads(topics: ThreadTopic[], messages: ThreadMessage[], requests: RequestRow[], trips: TripRow[]): Thread[] {
  const byKey = new Map<string, ThreadMessage[]>();
  messages.forEach((m) => {
    const list = byKey.get(m.key) || [];
    list.push(m);
    byKey.set(m.key, list);
  });
  const keys = new Set<string>([...topics.map((t) => t.key), ...byKey.keys()]);
  const out: Thread[] = [];
  keys.forEach((key) => {
    const topic = topics.find((t) => t.key === key);
    const msgs = (byKey.get(key) || []).sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
    const last = msgs[msgs.length - 1] || null;
    const unread = msgs.filter((m) => !m.read && (m.fromDesk || m.system)).length;
    if (key === "GEN") {
      out.push({ key, type: "General", ref: "General", client: "General · not tied to a trip", route: "DESK ⇄ CHAT", status: "Chat", kind: "done", last, lastAt: last ? new Date(last.at).getTime() : 0, unread, href: "" });
      return;
    }
    const trip = trips.find((t) => t.threadKey === key || `TRI-${t.token}` === key || refText(t.ref) === key || t.token === key);
    const request = trip ? undefined : requests.find((r) => r.threadKey === key || r.requestId === key || refText(r.ref) === key || r.deal?.quoteId === key);
    const st = trip ? tripStatus(trip) : request ? requestStatus(request) : { label: topic?.label || "Open", kind: "waiting" as StatusKind };
    out.push({
      key,
      type: trip || /^TRI-/i.test(topic?.tag || key) ? "Trips" : "Requests",
      ref: trip ? refText(trip.ref) : request ? refText(request.ref) : topic?.tag || key,
      client: trip?.client || request?.client || "Other",
      route: trip?.route || request?.route || topic?.label || "",
      status: st.label,
      kind: st.kind,
      last,
      lastAt: last ? new Date(last.at).getTime() : topic?.lastAt ? new Date(topic.lastAt).getTime() : 0,
      unread,
      href: topic?.href || "",
      trip,
      request
    });
  });
  return out.sort((a, b) => b.lastAt - a.lastAt);
}

/** Every request or trip with activity: unread messages, activity in the last two days, or the desk working on it. */
export const isActive = (t: Thread) => t.type !== "General" && (t.unread > 0 || Date.now() - t.lastAt < 2 * DAY || t.kind === "action" || t.kind === "quote");

export const needsAction = (t: Thread) => t.unread > 0 || t.kind === "action" || t.kind === "quote";

/** What the Active now card says. */
export function activeState(t: Thread): string {
  if (t.unread > 0) return t.kind === "quote" ? "Quote ready · reply" : `${t.unread} new from the desk`;
  if (t.kind === "waiting" && t.request && t.request.status === "waiting") return "Desk sourcing aircraft";
  if (t.kind === "action") return "Action needed";
  return t.status;
}

/** Quick replies that fit the stage. */
export function quickReplies(t: Thread | undefined): string[] {
  if (!t || t.type === "General") return ["Please call me", "Any update?"];
  if (t.trip) return ["Passport details sent", "Payment on the way", "Ask for a change"];
  if (t.request?.status === "quoted") return ["Client accepts", "Ask for a change", "Any update?"];
  if (t.request?.deal?.state === "agreement_sent") return ["Sign link sent to the client", "Client signed on paper", "Ask for a change"];
  return ["Any update?", "Client is flexible on time", "Ask for a change"];
}
