/**
 * Where the app finds the Orbelo backend (API) and the web portal (for signing pages, client trip pages,
 * card payments and documents). Set once in .env (EXPO_PUBLIC_API_URL, EXPO_PUBLIC_WEB_URL) and changeable
 * on the sign-in screen under "Server settings"; the choice is saved on the phone.
 */
import { getItem, setItem } from "./storage";

const KEY_API = "orbelo_mobile_api_url";
const KEY_WEB = "orbelo_mobile_web_url";

/** "https://x.onrender.com" or "https://x.onrender.com/api/" → "https://x.onrender.com/api" */
export function normalizeApiUrl(raw: string): string {
  const t = String(raw || "").trim().replace(/\/+$/, "");
  if (!t) return "";
  return t.endsWith("/api") ? t : `${t}/api`;
}

export function normalizeWebUrl(raw: string): string {
  return String(raw || "").trim().replace(/\/+$/, "");
}

const fromEnvApi = normalizeApiUrl(process.env.EXPO_PUBLIC_API_URL || "");
const fromEnvWeb = normalizeWebUrl(process.env.EXPO_PUBLIC_WEB_URL || "");

let apiUrl = fromEnvApi;
let webUrl = fromEnvWeb;

export const getApiUrl = () => apiUrl;
export const getWebUrl = () => webUrl;

/** Loads the saved addresses (call once at start-up). */
export async function loadConfig() {
  const [a, w] = await Promise.all([getItem(KEY_API), getItem(KEY_WEB)]);
  if (a) apiUrl = normalizeApiUrl(a);
  if (w) webUrl = normalizeWebUrl(w);
  return { apiUrl, webUrl };
}

export async function saveConfig(next: { apiUrl: string; webUrl: string }) {
  apiUrl = normalizeApiUrl(next.apiUrl);
  webUrl = normalizeWebUrl(next.webUrl);
  await Promise.all([setItem(KEY_API, apiUrl), setItem(KEY_WEB, webUrl)]);
  return { apiUrl, webUrl };
}

/** A web portal path as a full address ("/sign/CA-…" → "https://portal…/sign/CA-…"). */
export function webLink(path: string) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return webUrl ? `${webUrl}${path.startsWith("/") ? "" : "/"}${path}` : "";
}
