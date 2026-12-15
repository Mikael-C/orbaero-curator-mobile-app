/**
 * OrbAero backend client for the Curator app: the same endpoints the web Curator portal uses (/api/curator/…),
 * with the sign-in kept in the phone's keychain and renewed automatically, like the web app.
 */
import { getApiUrl, getWebUrl } from "./config";
import { announceChanged, emit } from "./events";
import { getItem, removeItem, setItem } from "./storage";

const ACCESS_KEY = "orbaero_access_token";
const REFRESH_KEY = "orbaero_refresh_token";
/** Keys used by earlier builds; read once so nobody is signed out by the update. */
const OLD_KEYS = { access: ["orb", "elo_access_token"].join(""), refresh: ["orb", "elo_refresh_token"].join("") };

let accessToken: string | null = null;
let refreshToken: string | null = null;

export async function loadSession() {
  let [a, r] = await Promise.all([getItem(ACCESS_KEY), getItem(REFRESH_KEY)]);
  if (!a && !r) {
    const [oa, or] = await Promise.all([getItem(OLD_KEYS.access), getItem(OLD_KEYS.refresh)]);
    if (oa || or) {
      a = oa;
      r = or;
      await Promise.all([oa ? setItem(ACCESS_KEY, oa) : null, or ? setItem(REFRESH_KEY, or) : null, removeItem(OLD_KEYS.access), removeItem(OLD_KEYS.refresh)]);
    }
  }
  accessToken = a;
  refreshToken = r;
  return Boolean(a || r);
}

export async function saveSession(tokens: { accessToken?: string | null; refreshToken?: string | null }) {
  if (tokens.accessToken) {
    accessToken = tokens.accessToken;
    await setItem(ACCESS_KEY, tokens.accessToken);
  }
  if (tokens.refreshToken) {
    refreshToken = tokens.refreshToken;
    await setItem(REFRESH_KEY, tokens.refreshToken);
  }
}

export async function clearSession() {
  accessToken = null;
  refreshToken = null;
  await Promise.all([removeItem(ACCESS_KEY), removeItem(REFRESH_KEY)]);
}

export const currentAccessToken = () => accessToken;

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function base64Decode(input: string): string {
  const s = input.replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/]/g, "");
  let out = "";
  let buffer = 0;
  let bits = 0;
  for (const ch of s) {
    buffer = (buffer << 6) | B64.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out += String.fromCharCode((buffer >> bits) & 0xff);
    }
  }
  return out;
}

/** Seconds until the access token expires (null when it cannot be read). */
function secondsLeft(token: string | null): number | null {
  if (!token) return null;
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const json = JSON.parse(base64Decode(part));
    return typeof json.exp === "number" ? json.exp - Date.now() / 1000 : null;
  } catch {
    return null;
  }
}

let renewing: Promise<string | null> | null = null;
function renewAccessToken(): Promise<string | null> {
  if (renewing) return renewing;
  const run = (async () => {
    if (!refreshToken) return null;
    try {
      const res = await fetch(`${getApiUrl()}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken })
      });
      if (!res.ok) return null;
      const json = await res.json().catch(() => null);
      const next = json?.data?.accessToken;
      if (!next) return null;
      await saveSession({ accessToken: next, refreshToken: json?.data?.refreshToken });
      return next as string;
    } catch {
      // No network: keep the session, the next request tries again
      return accessToken;
    }
  })();
  renewing = run;
  run.finally(() => {
    if (renewing === run) renewing = null;
  });
  return run;
}

const NO_RENEW = ["/auth/login", "/auth/refresh", "/auth/logout"];
const QUIET = ["/auth", "/badges", "/notifications/read-by-path"];

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: any;
  constructor(message: string, status: number, code?: string, data?: any) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

async function request<T = any>(endpoint: string, options: { method?: string; body?: any } = {}): Promise<T> {
  const base = getApiUrl();
  if (!base) throw new ApiError("The server address is not set. Open Server settings on the sign-in screen.", 0, "NO_SERVER");
  const path = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${base}${path}`;
  const canRenew = !NO_RENEW.some((p) => path.startsWith(p));
  const method = String(options.method || "GET").toUpperCase();

  if (canRenew && refreshToken) {
    const left = secondsLeft(accessToken);
    if (!accessToken || (left !== null && left < 120)) await renewAccessToken();
  }

  const send = (token: string | null) =>
    fetch(url, {
      method,
      headers: { "Content-Type": "application/json", Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: options.body === undefined ? undefined : typeof options.body === "string" ? options.body : JSON.stringify(options.body)
    });

  let res: Response;
  try {
    res = await send(accessToken);
  } catch {
    throw new ApiError("The server could not be reached. Check your connection and the server address.", 0, "NETWORK");
  }

  if (res.status === 401 && canRenew && refreshToken) {
    const used = accessToken;
    const fresh = await renewAccessToken();
    if (fresh && fresh !== used) {
      try {
        res = await send(fresh);
      } catch {
        throw new ApiError("The server could not be reached. Check your connection.", 0, "NETWORK");
      }
    } else if (!fresh) {
      await clearSession();
      emit("session-ended");
      throw new ApiError("Your session has ended. Please sign in again.", 401, "SESSION_ENDED");
    }
  }

  if (res.ok) {
    if (method !== "GET" && !QUIET.some((p) => path.startsWith(p))) announceChanged();
    const text = await res.text();
    if (!text) return {} as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      return {} as T;
    }
  }
  const errorData: any = await res.json().catch(() => ({ message: res.statusText }));
  if (res.status === 401 && canRenew) {
    await clearSession();
    emit("session-ended");
  }
  throw new ApiError(errorData?.message || `Request failed (${res.status})`, res.status, errorData?.code, errorData);
}

const enc = encodeURIComponent;
/** Return addresses for the web pages the server builds links to (signing link, client trip page, card payment). */
const origin = () => getWebUrl();

export interface BellItem {
  id: string;
  title: string;
  message: string;
  link: string;
  ref: string;
  event: string;
  priority: string;
  read: boolean;
  createdAt: string;
}
export interface ThreadMessage {
  id: string;
  from: string;
  fromDesk: boolean;
  system?: boolean;
  text: string;
  at: string;
  read: boolean;
  key: string;
  tag: string;
  href: string;
}
export interface ThreadTopic {
  key: string;
  tag: string;
  label: string;
  href: string;
  lastAt: string | null;
}
export interface ClientLinkState {
  state: "not_shared" | "shared" | "revoked" | "expired";
  showPrices: boolean;
  url: string;
  authorisedBy: string;
  authorisedByRole?: string;
  authorisedAt: string | null;
  revokedAt: string | null;
  revokedBy?: string;
  expiresAt: string | null;
  hasCurator?: boolean;
  emailed?: boolean;
}

type Res<T = any> = { success: boolean; data: T; message?: string };

export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<Res<{ accessToken?: string; token?: string; refreshToken: string; user: any }>>("/auth/login", { method: "POST", body: { email, password } }),
    me: () => request<Res<any>>("/auth/me"),
    logout: () => request<Res<any>>("/auth/logout", { method: "POST", body: { refreshToken } }),
    forgotPassword: (email: string) => request<Res<any>>("/auth/forgot-password", { method: "POST", body: { email, origin: origin() } }),
    changePassword: (currentPassword: string, newPassword: string) =>
      request<Res<{ accessToken: string; refreshToken: string }>>("/auth/change-password", { method: "PUT", body: { currentPassword, newPassword } })
  },
  curator: {
    me: () => request<Res<any>>("/curator/me"),
    introductions: () => request<Res<any>>("/curator/introductions"),
    introduce: (body: { name: string; phone: string; email?: string; need?: string }) => request<Res<any>>("/curator/introductions", { method: "POST", body }),
    threadAll: () => request<Res<{ messages: ThreadMessage[]; unread: number; topics: ThreadTopic[] }>>("/curator/thread"),
    thread: (key: string) => request<Res<any>>(`/curator/messages/${enc(key)}`),
    sendThread: (key: string, message: string) => request<Res<any>>(`/curator/messages/${enc(key)}`, { method: "POST", body: { message } }),
    earnings: () => request<Res<any>>("/curator/earnings"),
    payoutStatement: (token: string) => request<Res<any>>(`/curator/earnings/${enc(token)}/statement`),
    savePassengers: (tripId: string, people: any[], what: string) =>
      request<Res<any>>(`/curator/trips/${enc(tripId)}/passengers`, { method: "PUT", body: { people, what } }),
    shareClientLink: (tripId: string, showPrices: boolean) =>
      request<Res<ClientLinkState>>(`/curator/trips/${enc(tripId)}/client-link`, { method: "POST", body: { showPrices, origin: origin() } }),
    revokeClientLink: (tripId: string) => request<Res<ClientLinkState>>(`/curator/trips/${enc(tripId)}/client-link`, { method: "DELETE" }),
    requests: () => request<Res<any>>("/curator/requests"),
    requestDetail: (id: string) => request<Res<any>>(`/curator/requests/${enc(id)}`),
    createRequest: (data: any) => request<Res<any>>("/curator/requests", { method: "POST", body: data }),
    messageDesk: (requestId: string, message: string) => request<Res<any>>(`/curator/requests/${enc(requestId)}/messages`, { method: "POST", body: { message } }),
    quote: (id: string) => request<Res<any>>(`/curator/quotes/${enc(id)}`),
    declineQuote: (id: string, data: { reason: string; note?: string }) => request<Res<any>>(`/curator/quotes/${enc(id)}/decline`, { method: "POST", body: data }),
    confirmQuote: (id: string, option?: string) => request<Res<any>>(`/curator/quotes/${enc(id)}/confirm`, { method: "POST", body: option ? { option } : {} }),
    sendSignLink: (quoteId: string, email: string, note?: string) =>
      request<Res<{ url: string; sentTo: string; sentAt: string }>>(`/curator/quotes/${enc(quoteId)}/sign-link`, { method: "POST", body: { email, note, origin: origin() } }),
    uploadSignedAgreement: (target: { quoteId?: string; requestId?: string }, body: { file: string; fileName: string; signerName: string; signerPosition?: string }) =>
      request<Res<any>>(
        target.requestId ? `/curator/requests/${enc(target.requestId)}/signed-agreement` : `/curator/quotes/${enc(String(target.quoteId || ""))}/signed-agreement`,
        { method: "POST", body }
      ),
    tripFile: (id: string, kind: "agreement" | "certificate" | "signed_upload") => request<Res<{ fileName: string; dataUrl: string }>>(`/curator/trips/${enc(id)}/files/${kind}`),
    askTripChange: (id: string, message: string) => request<Res<any>>(`/curator/trips/${enc(id)}/change`, { method: "POST", body: { message } }),
    askChange: (id: string, message: string) => request<Res<any>>(`/curator/quotes/${enc(id)}/change`, { method: "POST", body: { message } }),
    trips: () => request<Res<any[]>>("/curator/trips"),
    trip: (id: string) => request<Res<any>>(`/curator/trips/${enc(id)}`),
    uploadProof: (id: string, data: { proofUrl: string; proofName: string; invoiceNumber?: string; reference?: string }) =>
      request<Res<any>>(`/curator/trips/${enc(id)}/proof`, { method: "POST", body: data }),
    clients: () => request<Res<any[]>>("/curator/clients"),
    addClient: (data: any) => request<Res<any>>("/curator/clients", { method: "POST", body: data }),
    linkClient: (id: string) => request<Res<any>>(`/curator/clients/${enc(id)}/link`, { method: "POST" }),
    client: (id: string) => request<Res<any>>(`/curator/clients/${enc(id)}`),
    updateClient: (id: string, data: any) => request<Res<any>>(`/curator/clients/${enc(id)}`, { method: "PATCH", body: data }),
    addClientPerson: (id: string, data: any) => request<Res<any>>(`/curator/clients/${enc(id)}/people`, { method: "POST", body: data }),
    updateClientPerson: (id: string, pid: string, data: any) => request<Res<any>>(`/curator/clients/${enc(id)}/people/${enc(pid)}`, { method: "PATCH", body: data }),
    removeClientPerson: (id: string, pid: string) => request<Res<any>>(`/curator/clients/${enc(id)}/people/${enc(pid)}`, { method: "DELETE" }),
    addClientNote: (id: string, data: { text: string; kind?: string; followUpAt?: string; visibility?: "shared" | "private" }) =>
      request<Res<any>>(`/curator/clients/${enc(id)}/notes`, { method: "POST", body: data }),
    updateClientNote: (id: string, nid: string, data: { done?: boolean; text?: string }) =>
      request<Res<any>>(`/curator/clients/${enc(id)}/notes/${enc(nid)}`, { method: "PATCH", body: data }),
    removeClientNote: (id: string, nid: string) => request<Res<any>>(`/curator/clients/${enc(id)}/notes/${enc(nid)}`, { method: "DELETE" }),
    documents: () => request<Res<any>>("/curator/documents"),
    libraryDocument: (code: string) => request<Res<any>>(`/curator/documents/library/${enc(code)}`),
    acknowledge: (code: string) => request<Res<any>>(`/curator/documents/library/${enc(code)}/acknowledge`, { method: "POST" }),
    signAgreement: () => request<Res<any>>("/curator/agreement/sign", { method: "POST" }),
    tokens: () => request<Res<any>>("/curator/tokens"),
    buyTokens: (tokens: number) => request<Res<any>>("/curator/tokens/buy", { method: "POST", body: { tokens, origin: origin() } }),
    checkPurchase: (id: string) => request<Res<any>>(`/curator/tokens/purchases/${enc(id)}/check`, { method: "POST" }),
    /* Additions from the build pack (Data and back-end changes). Screens fall back gracefully while the back end
       does not have them yet: see BACKEND.md. */
    registerPushToken: (token: string, platform: string) => request<Res<any>>("/curator/push-token", { method: "POST", body: { token, platform } }),
    savePreferences: (prefs: { theme?: string; defaultView?: "full" | "referral" }) => request<Res<any>>("/curator/me/preferences", { method: "PATCH", body: prefs }),
    patron: () => request<Res<any>>("/curator/patron"),
    setPayoutPreference: (preference: "bank_transfer" | "flight_credit") => request<Res<any>>("/curator/patron/payout-preference", { method: "PUT", body: { preference } }),
    documentLink: (tripId: string, doc: { docType?: string; ref?: string; file?: string }) =>
      request<Res<{ url: string; expiresAt?: string }>>(`/curator/trips/${enc(tripId)}/document-links`, { method: "POST", body: { ...doc, origin: origin() } }),
    scanPassport: (tripId: string, body: { personKey: string | null; image: string; fileName: string }) =>
      request<Res<any>>(`/curator/trips/${enc(tripId)}/passengers/scan`, { method: "POST", body }),
    passportScanImage: (tripId: string, scanId: string) =>
      request<Res<{ fileName: string; dataUrl: string }>>(`/curator/trips/${enc(tripId)}/passengers/scans/${enc(scanId)}/image`),
    revokeDocumentLink: (tripId: string, linkId: string) => request<Res<any>>(`/curator/trips/${enc(tripId)}/document-links/${enc(linkId)}`, { method: "DELETE" }),
    estimate: (params: Record<string, string | number | undefined>) => {
      const q = Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== "")
        .map(([k, v]) => `${enc(k)}=${enc(String(v))}`)
        .join("&");
      return request<Res<any>>(`/curator/estimate?${q}`);
    }
  },
  registry: {
    cancellation: (bookingId: string) => request<Res<any>>(`/registry/trips/${enc(bookingId)}/cancellation`),
    requestCancellation: (bookingId: string, data: { reason: string; note?: string }) =>
      request<Res<any>>(`/registry/trips/${enc(bookingId)}/cancellation/request`, { method: "POST", body: data })
  },
  notifications: {
    list: () => request<{ notifications: BellItem[]; unreadCount: number }>("/notifications"),
    markRead: (id: string) => request<any>(`/notifications/${enc(id)}/read`, { method: "PATCH" }),
    readByPath: (path: string) => request<{ updated: number }>("/notifications/read-by-path", { method: "PATCH", body: { path } }),
    markAllRead: () => request<any>("/notifications/mark-all-read", { method: "PATCH" })
  },
  search: (q: string) =>
    request<
      Res<{
        query: string;
        core: string;
        open: string | null;
        groups: { core: string; exact: boolean; items: { type: string; ref: string; label: string; href: string; version?: string }[] }[];
      }>
    >(`/search?q=${enc(q)}`),
  airports: {
    search: (q: string, limit = 20) => request<any[]>(`/airports/search?q=${enc(q)}&limit=${limit}`)
  }
};
