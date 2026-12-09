/** The right side of the portal header: tokens and the notification bell (with its unread count). */
import React, { useCallback, useEffect, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { on } from "@/lib/events";
import { C } from "./theme";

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

export function HeaderRight() {
  const { me } = useAuth();
  const unread = useBellCount();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginRight: 12 }}>
      <Pressable onPress={() => router.push("/search")} hitSlop={8} accessibilityLabel="Search">
        <Text style={{ fontSize: 18 }}>🔍</Text>
      </Pressable>
      <Pressable onPress={() => router.push("/tokens")} hitSlop={8} accessibilityLabel="Tokens">
        <Text style={{ fontSize: 14, color: C.sub }}>
          Tokens <Text style={{ fontWeight: "700", color: C.ink }}>{me ? me.tokens : "–"}</Text>
        </Text>
      </Pressable>
      <Pressable onPress={() => router.push("/notifications")} hitSlop={8} accessibilityLabel={unread ? `Notifications, ${unread} unread` : "Notifications"}>
        <Text style={{ fontSize: 18 }}>🔔</Text>
        {unread > 0 ? (
          <View style={{ position: "absolute", top: -6, right: -10, backgroundColor: C.gold, borderRadius: 9, minWidth: 18, paddingHorizontal: 4, alignItems: "center" }}>
            <Text style={{ color: C.white, fontSize: 11, fontWeight: "700" }}>{unread > 99 ? "99+" : unread}</Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

export function HeaderTitle() {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: C.gold }} />
      <Text style={{ fontWeight: "700", letterSpacing: 1.5, color: C.ink, fontSize: 16 }}>ORBAERO</Text>
      <View style={{ backgroundColor: C.greyTint, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
        <Text style={{ fontSize: 12, color: C.sub }}>Curator</Text>
      </View>
    </View>
  );
}
