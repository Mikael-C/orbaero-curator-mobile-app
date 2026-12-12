/**
 * The backend gives web portal addresses ("/agent/trips/FE1234", "/agent/quotes/quo-fe1234-002", …) in
 * notifications, messages, search results and next steps. This turns them into the app's own screens.
 */
import { router, type Href } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { webLink } from "./config";

export function appRouteFor(href: string): string | null {
  const raw = String(href || "").trim();
  if (!raw) return null;
  const path = raw.replace(/^https?:\/\/[^/]+/i, "");
  const [p, query = ""] = path.split("?");
  const parts = p.split("/").filter(Boolean).map((x) => decodeURIComponent(x));
  if (parts[0] !== "agent") {
    // Desk links in a Curator's bell are rare; trips and quotes still have Curator screens
    if (parts[0] === "trips" && parts[1]) return `/trips/${encodeURIComponent(parts[1])}`;
    if (parts[0] === "quotes" && parts[1]) return `/quotes/${encodeURIComponent(parts[1])}`;
    return null;
  }
  const [, section, id, sub] = parts;
  const params = new URLSearchParams(query);
  switch (section) {
    case undefined:
    case "overview":
      return "/";
    case "requests":
      if (id === "new") return `/requests/new${query ? `?${query}` : ""}`;
      return id ? `/requests/${encodeURIComponent(id)}` : "/requests";
    case "quotes":
      return id ? `/quotes/${encodeURIComponent(id)}` : "/requests";
    case "trips":
      return id ? `/trips/${encodeURIComponent(id)}` : "/trips";
    case "clients":
      return id ? `/clients/${encodeURIComponent(id)}` : "/clients";
    case "messages": {
      const about = params.get("about");
      return about ? `/conversation/${encodeURIComponent(about)}` : "/inbox";
    }
    case "earnings":
      return "/earnings";
    case "documents":
      return "/documents";
    case "tokens":
    case "wallet":
      return "/wallet";
    case "estimate":
      return "/estimate";
    case "introductions":
    case "referral":
      return "/referral";
    default:
      void sub;
      return null;
  }
}

/** Opens a backend link: in the app when it has a screen for it, otherwise on the web portal. */
export async function openHref(href: string) {
  const route = appRouteFor(href);
  if (route) {
    router.push(route as Href);
    return;
  }
  const url = webLink(href);
  if (url) await WebBrowser.openBrowserAsync(url);
}
