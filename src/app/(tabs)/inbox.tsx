import React, { useCallback, useEffect, useMemo, useState } from "react";
import { LayoutAnimation, Platform, Pressable, ScrollView, Text, UIManager, View } from "react-native";
import { router } from "expo-router";
import { api, type ThreadMessage, type ThreadTopic } from "@/lib/api";
import { when } from "@/lib/format";
import { getItem, setItem } from "@/lib/storage";
import { placesOf } from "@/lib/places";
import type { RequestRow, TripRow } from "@/lib/status";
import { activeState, buildThreads, isActive, needsAction, type Thread } from "@/lib/threads";
import { useLoad } from "@/lib/useLoad";
import { useTheme } from "@/theme/ThemeProvider";
import { alpha } from "@/theme/tokens";
import { F, type as TY } from "@/theme/typography";
import { Icon } from "@/components/icons";
import { LiveDot, Rise } from "@/components/motion";
import { Chip, ChipRow, EmptyState, ErrorBanner, Screen, SearchInput, Skeleton, initialsOf, statusColor } from "@/components/ui";

type Filter = "All" | "Needs action" | "Requests" | "Trips" | "General";

/** Which client groups the Curator closed, kept on the phone so the inbox opens the way they left it. */
const COLLAPSED_KEY = "orbaero_inbox_collapsed";
if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  try {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  } catch {
    /* not needed on the new architecture */
  }
}
type InboxData = { messages: ThreadMessage[]; unread: number; topics: ThreadTopic[]; desk?: { status?: string } };

/** 05 Desk inbox: search, filters, Active now, conversations grouped by client (one per request or trip). */
export default function Inbox() {
  const { p } = useTheme();
  const inbox = useLoad<InboxData>(() => api.curator.threadAll(), [], { pollMs: 30000 });
  const reqs = useLoad<{ rows: RequestRow[] }>(() => api.curator.requests(), []);
  const trips = useLoad<TripRow[]>(() => api.curator.trips(), []);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("All");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let alive = true;
    getItem(COLLAPSED_KEY)
      .then((raw) => {
        if (!alive || !raw) return;
        try {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") setCollapsed(parsed);
        } catch {
          /* ignore a damaged value */
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const toggleGroup = useCallback((client: string) => {
    try {
      LayoutAnimation.configureNext(LayoutAnimation.create(200, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity));
    } catch {
      /* animation is optional */
    }
    setCollapsed((prev) => {
      const next = { ...prev };
      if (next[client]) delete next[client];
      else next[client] = true;
      setItem(COLLAPSED_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, []);
  // A search shows every match, even inside closed groups
  const searching = q.trim().length > 0;

  const threads = useMemo(
    () => (inbox.data ? buildThreads(inbox.data.topics || [], inbox.data.messages || [], reqs.data?.rows || [], trips.data || []) : []),
    [inbox.data, reqs.data, trips.data]
  );
  const active = threads.filter(isActive);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return threads.filter((x) => {
      if (filter === "Needs action" && !needsAction(x)) return false;
      if ((filter === "Requests" || filter === "Trips" || filter === "General") && x.type !== filter) return false;
      return !t || [x.client, x.route, x.ref, x.last?.text].filter(Boolean).join(" ").toLowerCase().includes(t);
    });
  }, [threads, filter, q]);
  const groups = useMemo(() => {
    const out: { client: string; rows: Thread[] }[] = [];
    shown.forEach((t) => {
      let g = out.find((x) => x.client === t.client);
      if (!g) {
        g = { client: t.client, rows: [] };
        out.push(g);
      }
      g.rows.push(t);
    });
    // General last
    return out.sort((a, b) => (a.client.startsWith("General") ? 1 : b.client.startsWith("General") ? -1 : 0));
  }, [shown]);

  const desk = String(inbox.data?.desk?.status || "");
  const open = (t: Thread) => router.push(`/conversation/${encodeURIComponent(t.key)}`);
  const refresh = () => {
    inbox.onRefresh();
    reqs.onRefresh();
    trips.onRefresh();
  };

  return (
    <Screen tabs topInset gap={14} refreshing={inbox.refreshing} onRefresh={refresh}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={[TY.title, { color: p.text }]} accessibilityRole="header">
          Inbox
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: desk === "away" ? p.gold : desk === "online" ? p.green : p.textMuted }} />
          <Text style={{ fontFamily: F.body600, fontSize: 12, color: desk === "away" ? p.goldText : desk === "online" ? p.green : p.textMuted }}>
            {desk === "online" ? "Desk online" : desk === "away" ? "Desk away" : "Replies in about 30 min"}
          </Text>
        </View>
      </View>
      <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted, marginTop: -8 }}>
        Your line to the OrbAero Desk · {active.length} active{desk ? " · replies in about 30 min" : ""}
      </Text>
      <SearchInput value={q} onChangeText={setQ} placeholder="Client, route or reference" />
      <ChipRow>
        {(["All", "Needs action", "Requests", "Trips", "General"] as Filter[]).map((f) => (
          <Chip key={f} label={f} on={filter === f} onPress={() => setFilter(f)} />
        ))}
      </ChipRow>

      {inbox.error && inbox.data ? <ErrorBanner text={inbox.error} onRetry={() => inbox.reload()} /> : null}
      {!inbox.data ? (
        inbox.error ? (
          <ErrorBanner text={inbox.error} onRetry={() => inbox.reload()} />
        ) : (
          <Skeleton rows={4} height={76} />
        )
      ) : (
        <>
          {active.length && filter === "All" && !q ? (
            <View style={{ gap: 8 }}>
              <Text style={{ fontFamily: F.body700, fontSize: 12, letterSpacing: 0.7, textTransform: "uppercase", color: p.textMuted, marginHorizontal: 4 }}>Active now</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
                {active.map((t) => {
                  const c = t.unread > 0 && t.kind !== "quote" ? p.sky : statusColor(p, t.kind === "done" ? "booked" : t.kind);
                  return (
                    <Pressable
                      key={t.key}
                      onPress={() => open(t)}
                      accessibilityRole="button"
                      accessibilityLabel={`${t.ref}, ${t.route}, ${t.client}. ${activeState(t)}`}
                      style={{ width: 150, padding: 12, borderRadius: 18, borderWidth: 1, borderColor: alpha(c, 0.35), backgroundColor: p.surface }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <LiveDot color={c} />
                        <Text style={{ fontFamily: F.mono500, fontSize: 10, color: p.textMuted }} numberOfLines={1}>
                          {t.ref}
                        </Text>
                      </View>
                      <Text style={{ fontFamily: F.sora700, fontSize: 16, color: p.text, marginTop: 6 }} numberOfLines={1}>
                        {routeShort(t.route)}
                      </Text>
                      <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted, marginTop: 2 }} numberOfLines={1}>
                        {t.client}
                      </Text>
                      <Text style={{ fontFamily: F.body700, fontSize: 11, color: c, marginTop: 8 }} numberOfLines={1}>
                        {activeState(t)}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
          {groups.length === 0 ? (
            threads.length === 0 ? (
              <EmptyState text="No conversations yet. Each request and trip gets its own line to the desk." action="Message the desk" onAction={() => router.push("/conversation/GEN")} />
            ) : (
              <EmptyState text="Nothing here yet" />
            )
          ) : (
            groups.map((g, gi) => {
              const closed = Boolean(collapsed[g.client]) && !searching;
              const unread = g.rows.reduce((n, t) => n + (t.unread || 0), 0);
              const action = g.rows.filter(needsAction).length;
              const label = g.rows.length === 1 ? "1 thread" : `${g.rows.length} threads`;
              return (
                <View key={g.client} style={{ gap: 6 }}>
                  <Pressable
                    onPress={() => toggleGroup(g.client)}
                    disabled={searching}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: !closed }}
                    accessibilityLabel={`${g.client}, ${label}${unread ? `, ${unread} unread` : ""}. ${closed ? "Tap to show the threads" : "Tap to hide the threads"}`}
                    hitSlop={4}
                    style={({ pressed }) => [
                      { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4, paddingVertical: 6, minHeight: 40, borderRadius: 12 },
                      pressed && { backgroundColor: p.surface2 }
                    ]}
                  >
                    <View style={{ width: 24, height: 24, borderRadius: 8, backgroundColor: p.surface2, alignItems: "center", justifyContent: "center" }}>
                      <Text style={{ fontFamily: F.body700, fontSize: 10, color: p.sky }}>{g.client.startsWith("General") ? "OA" : initialsOf(g.client)}</Text>
                    </View>
                    <Text style={{ flex: 1, fontFamily: F.body700, fontSize: 12, letterSpacing: 0.7, textTransform: "uppercase", color: p.textMuted }} numberOfLines={1}>
                      {g.client}
                    </Text>
                    {closed && unread > 0 ? (
                      <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: p.amber, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 }}>
                        <Text style={{ fontFamily: F.body700, fontSize: 11, color: p.onGold }}>{unread}</Text>
                      </View>
                    ) : closed && action > 0 ? (
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.amber }} />
                    ) : null}
                    <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted }}>{label}</Text>
                    {!searching ? (
                      <View style={{ transform: [{ rotate: closed ? "0deg" : "90deg" }] }}>
                        <Icon name="chevron" size={14} color={p.textMuted} />
                      </View>
                    ) : null}
                  </Pressable>
                  {closed
                    ? null
                    : g.rows.map((t, i) => (
                        <Rise key={t.key} index={gi + i}>
                          <ThreadRow t={t} onPress={() => open(t)} />
                        </Rise>
                      ))}
                </View>
              );
            })
          )}
        </>
      )}
    </Screen>
  );
}

const routeShort = (route: string) => {
  const ps = placesOf(route);
  if (ps.length === 3 && ps[0].code === ps[2].code) return `${ps[0].code} ⇄ ${ps[1].code}`;
  return ps.length >= 2 ? `${ps[0].code} → ${ps[ps.length - 1].code}` : route || "—";
};

/** Route badge (two codes stacked, tinted by status), reference, status chip, last message, time and unread count. */
function ThreadRow({ t, onPress }: { t: Thread; onPress: () => void }) {
  const { p } = useTheme();
  const ps = placesOf(t.route);
  const a = t.type === "General" ? "DESK" : ps[0]?.code || "—";
  const b = t.type === "General" ? "CHAT" : (ps.length === 3 && ps[0].code === ps[2].code ? ps[1] : ps[ps.length - 1])?.code || "";
  const c = statusColor(p, t.kind === "done" && t.type !== "General" ? "booked" : t.kind);
  const who = t.last ? (t.last.system ? "" : t.last.fromDesk ? "Desk: " : "You: ") : "";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t.ref}, ${t.status}. ${t.unread ? `${t.unread} unread. ` : ""}${t.last?.text || ""}`}
      style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 20, backgroundColor: p.surface }, pressed && { opacity: 0.8 }]}
    >
      <View style={{ width: 48, paddingVertical: 6, borderRadius: 14, alignItems: "center", backgroundColor: alpha(c, 0.15) }}>
        <Text style={{ fontFamily: F.sora700, fontSize: 12, lineHeight: 15, color: t.kind === "waiting" ? p.goldText : c }}>{a}</Text>
        <Text style={{ fontSize: 9, color: c, opacity: 0.7 }}>▼</Text>
        <Text style={{ fontFamily: F.sora700, fontSize: 12, lineHeight: 15, color: t.kind === "waiting" ? p.goldText : c }}>{b}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={{ fontFamily: F.mono500, fontSize: 11, color: p.textMuted }} numberOfLines={1}>
            {t.ref}
          </Text>
          <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7, backgroundColor: alpha(c, 0.15) }}>
            <Text style={{ fontFamily: F.body700, fontSize: 10, color: t.kind === "waiting" ? p.goldText : c }}>{t.status}</Text>
          </View>
        </View>
        <Text style={{ marginTop: 4, fontFamily: t.unread ? F.body600 : F.body500, fontSize: 13, color: t.unread ? p.text : p.textMuted }} numberOfLines={1}>
          {t.last ? `${who}${t.last.text}` : "No messages yet"}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end", gap: 6 }}>
        <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted }}>{t.last ? when(t.last.at) : "—"}</Text>
        {t.unread ? (
          <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: p.amber, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 }}>
            <Text style={{ fontFamily: F.body700, fontSize: 11, color: p.onGold }}>{t.unread}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}
