/** Incoming links (orbaero://… and the OrbAero domain) mapped to the app's screens before they open. */
import { routeForPath } from "@/lib/deeplinks";

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    return routeForPath(path) || "/";
  } catch {
    return "/";
  }
}
