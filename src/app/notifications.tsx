import { useTheme } from "@/theme/ThemeProvider";
import React, { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { api, type BellItem } from "@/lib/api";
import { emit } from "@/lib/events";
import { when } from "@/lib/format";
import { openHref } from "@/lib/links";
import { Button, LoadState, Mu, T } from "@/components/ui";
import { C } from "@/components/theme";

/** The bell (web: NotificationBell): the last events for you, newest first, each opening its record. */
export default function Notifications() {
  useTheme();
  const [items, setItems] = useState<BellItem[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.notifications.list();
      setItems(Array.isArray(res?.notifications) ? res.notifications : []);
      setUnread(Number(res?.unreadCount) || 0);
      setError(null);
    } catch (err: any) {
      setError(err?.message || "Notifications could not be loaded.");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const openItem = async (n: BellItem) => {
    if (!n.read) {
      setItems((list) => (list || []).map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      setUnread((u) => Math.max(0, u - 1));
      api.notifications
        .markRead(n.id)
        .then(() => emit("notifications-changed"))
        .catch(() => undefined);
    }
    if (n.link) await openHref(n.link);
  };
  const markAll = async () => {
    setItems((list) => (list || []).map((x) => ({ ...x, read: true })));
    setUnread(0);
    await api.notifications.markAllRead().catch(() => undefined);
    emit("notifications-changed");
  };

  if (!items)
    return (
      <View style={{ flex: 1, padding: 16, backgroundColor: C.cream }}>
        <LoadState loading={!error} error={error} onRetry={load} />
      </View>
    );
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: C.cream }}
      contentContainerStyle={{ padding: 16 }}
      data={items}
      keyExtractor={(n) => n.id}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={C.gold}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
      ListHeaderComponent={unread > 0 ? <Button title="Mark all read" small onPress={markAll} style={{ alignSelf: "flex-end", marginBottom: 10 }} /> : undefined}
      renderItem={({ item: n }) => (
        <Pressable onPress={() => openItem(n)} style={({ pressed }) => [{ backgroundColor: C.white, borderRadius: 10, borderWidth: 1, borderColor: C.line, padding: 12, marginBottom: 8 }, pressed && { opacity: 0.7 }]}>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
            {!n.read ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.gold, marginTop: 7 }} /> : null}
            <View style={{ flex: 1 }}>
              <T bold={!n.read}>{n.title}</T>
              {n.message ? <Mu numberOfLines={3}>{n.message}</Mu> : null}
            </View>
            <Mu>{when(n.createdAt)}</Mu>
          </View>
        </Pressable>
      )}
      ListEmptyComponent={<Mu>Nothing new.</Mu>}
      ListFooterComponent={<Mu style={{ marginTop: 8 }}>Only events for you. Email copies are set in your profile on the web portal.</Mu>}
    />
  );
}
