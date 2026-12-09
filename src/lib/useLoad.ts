/**
 * Loads data from the backend with loading / error state, refreshes after any change made in the app, when the
 * screen comes back into view and when the app returns to the foreground (the web portal's useLoad).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { on } from "./events";

export function useLoad<T>(fetcher: () => Promise<any>, deps: React.DependencyList = [], opts: { pollMs?: number } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const alive = useRef(true);
  const loaded = useRef(false);
  const inFlight = useRef(false);

  const reload = useCallback(async (mode: "normal" | "silent" | "pull" = "normal") => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (mode === "pull") setRefreshing(true);
    else if (mode === "normal" || !loaded.current) setLoading(true);
    try {
      const res = await fetcher();
      if (alive.current) {
        loaded.current = true;
        setData((res && res.data !== undefined ? res.data : res) as T);
        setError(null);
      }
    } catch (err: any) {
      if (alive.current && (!loaded.current || mode !== "silent")) setError(err?.message || "Could not load. Check your connection and try again.");
    } finally {
      inFlight.current = false;
      if (alive.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    alive.current = true;
    loaded.current = false;
    setData(null);
    reload();
    const silent = () => reload("silent");
    const offs = [on("data-changed", silent), on("messages-changed", silent), on("tokens-changed", silent)];
    const sub = AppState.addEventListener("change", (s) => s === "active" && silent());
    const poll = opts.pollMs ? setInterval(silent, opts.pollMs) : null;
    return () => {
      alive.current = false;
      offs.forEach((off) => off());
      sub.remove();
      if (poll) clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload]);

  // Coming back to a screen shows fresh figures
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      reload("silent");
    }, [reload])
  );

  return { data, error, loading, refreshing, reload, setData, onRefresh: () => reload("pull") };
}
