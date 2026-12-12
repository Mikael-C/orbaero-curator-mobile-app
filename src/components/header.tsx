/** The notification bell's unread count, kept fresh every minute, after changes and when the app returns. */
import React, { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { api } from "@/lib/api";
import { on } from "@/lib/events";

export function useBellCount() {
  const [unread, setUnread] = useState(0);
  const load = useCallback(async () => {
    try {
      const res = await api.notifications.list();
      setUnread(Number(res?.unreadCount) || 0);
    } catch {
      /* keep the last count */
    }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    const off = on("notifications-changed", load);
    const sub = AppState.addEventListener("change", (s) => s === "active" && load());
    return () => {
      clearInterval(t);
      off();
      sub.remove();
    };
  }, [load]);
  return unread;
}
