/**
 * Deep links (build pack › Deep links): orbaero:// and the OrbAero domain map /requests/{id}, /trips/{id},
 * /trips/{id}/documents, /inbox/{threadId}, /wallet and /referral to the app's screens. Push notifications carry
 * one of these paths. Older portal paths (/agent/…) are understood too.
 */
import { appRouteFor } from "./links";

export function routeForPath(raw: string): string | null {
  const input = String(raw || "").trim();
  if (!input) return null;
  const path = input.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, "").replace(/^orbaero:\/*/i, "/");
  const [p, query = ""] = path.split("?");
  const parts = p.split("/").filter(Boolean).map((x) => decodeURIComponent(x));
  const q = query ? `?${query}` : "";
  const [a, b, c] = parts;
  switch (a) {
    case undefined:
      return "/";
    case "requests":
      if (b === "new") return `/requests/new${q}`;
      return b ? `/requests/${encodeURIComponent(b)}${q}` : "/requests";
    case "trips":
      if (b && c === "documents") return `/trip-documents/${encodeURIComponent(b)}`;
      return b ? `/trips/${encodeURIComponent(b)}${q}` : "/trips";
    case "inbox":
      return b ? `/conversation/${encodeURIComponent(b)}` : "/inbox";
    case "wallet":
      return `/wallet${q}`;
    case "referral":
      return b === "commission" ? "/referral/commission" : "/referral";
    case "profile":
      return "/profile";
    case "agent":
      return appRouteFor(path);
    default:
      return appRouteFor(path);
  }
}
