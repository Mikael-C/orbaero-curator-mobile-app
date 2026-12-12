import React, { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { api } from "@/lib/api";
import { money, plural, refText } from "@/lib/format";
import { tripStatus, type TripRow } from "@/lib/status";
import { useLoad } from "@/lib/useLoad";
import { useTheme } from "@/theme/ThemeProvider";
import { alpha } from "@/theme/tokens";
import { F, type as TY } from "@/theme/typography";
import { Rise } from "@/components/motion";
import { RouteCodes } from "@/components/requestCards";
import { Chip, ChipRow, EmptyState, ErrorBanner, Screen, Skeleton, StatusChip } from "@/components/ui";

type Filter = "upcoming" | "action" | "past" | "all";
const at = (t: TripRow) => new Date(t.flightAt || t.departure || 0).getTime() || 0;

/** Trips list (built like screen 03): one card per trip, next flight first, with its status and open items. */
export default function Trips() {
  const { p } = useTheme();
  const { data, error, reload, refreshing, onRefresh } = useLoad<TripRow[]>(() => api.curator.trips(), []);
  const [filter, setFilter] = useState<Filter>("upcoming");
  const rows = useMemo(() => {
    const list = data || [];
    const live = (t: TripRow) => t.status !== "Cancelled" && t.status !== "Flown";
    const pick =
      filter === "upcoming" ? list.filter(live) : filter === "action" ? list.filter((t) => live(t) && ((t.open || 0) > 0 || t.missingPassports > 0)) : filter === "past" ? list.filter((t) => !live(t)) : list;
    return [...pick].sort((a, b) => (filter === "past" ? at(b) - at(a) : at(a) - at(b)));
  }, [data, filter]);
  const counts = useMemo(() => {
    const list = data || [];
    return { action: list.filter((t) => t.status !== "Cancelled" && t.status !== "Flown" && ((t.open || 0) > 0 || t.missingPassports > 0)).length };
  }, [data]);

  return (
    <Screen tabs topInset gap={16} refreshing={refreshing} onRefresh={onRefresh}>
      <Text style={[TY.title, { color: p.text }]} accessibilityRole="header">
        Trips
      </Text>
      <ChipRow>
        <Chip label="Upcoming" on={filter === "upcoming"} onPress={() => setFilter("upcoming")} />
        <Chip label="Needs action" on={filter === "action"} count={counts.action || undefined} onPress={() => setFilter("action")} />
        <Chip label="Past" on={filter === "past"} onPress={() => setFilter("past")} />
        <Chip label="All" on={filter === "all"} onPress={() => setFilter("all")} />
      </ChipRow>
      {error && data ? <ErrorBanner text={error} onRetry={() => reload()} /> : null}
      {!data ? (
        error ? (
          <ErrorBanner text={error} onRetry={() => reload()} />
        ) : (
          <Skeleton rows={3} height={150} />
        )
      ) : rows.length === 0 ? (
        filter === "upcoming" || filter === "all" ? (
          <EmptyState text="No trips yet. A trip shows here once the desk confirms the signed charter agreement." action="New request" onAction={() => router.push("/requests/new")} />
        ) : (
          <EmptyState text="Nothing here yet" />
        )
      ) : (
        rows.map((t, i) => {
          const st = tripStatus(t);
          const open = (t.open || 0) > 0;
          return (
            <Rise key={t.token} index={i}>
              <View style={{ borderRadius: 24, backgroundColor: p.surface, borderWidth: 1, borderColor: st.kind === "action" ? alpha(p.amber, 0.35) : p.border, overflow: "hidden" }}>
                <Pressable onPress={() => router.push(`/trips/${encodeURIComponent(t.token)}`)} accessibilityRole="button" accessibilityLabel={`Trip ${refText(t.ref)}, ${st.label}`} style={{ padding: 16, gap: 12 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <Text style={{ fontFamily: F.mono500, fontSize: 12, color: p.textMuted }}>{refText(t.ref)}</Text>
                    <StatusChip kind={st.kind}>{st.label}</StatusChip>
                  </View>
                  <RouteCodes route={t.route} right={<Text style={{ fontFamily: F.mono700, fontSize: 15, color: p.goldText }}>{money(t.price, t.currency)}</Text>} />
                  <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }} numberOfLines={2}>
                    {[t.client, t.flight].filter(Boolean).join(" · ") || "—"}
                  </Text>
                  {t.missingPassports > 0 || open ? (
                    <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                      {t.missingPassports > 0 ? <StatusChip kind="action">{`${plural(t.missingPassports, "passport")} missing`}</StatusChip> : null}
                      {open ? <StatusChip kind="waiting">{`${money(t.open, t.currency)} open`}</StatusChip> : null}
                    </View>
                  ) : null}
                </Pressable>
                <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: p.border }}>
                  <Pressable
                    onPress={() => router.push(`/conversation/${encodeURIComponent(t.threadKey || `TRI-${t.token}`)}`)}
                    accessibilityRole="button"
                    style={{ flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6 }}
                  >
                    <Text style={{ fontFamily: F.body700, fontSize: 13, color: p.gold }}>Message desk</Text>
                    {t.unread ? (
                      <View style={{ minWidth: 18, height: 18, borderRadius: 9, backgroundColor: p.amber, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}>
                        <Text style={{ fontFamily: F.body700, fontSize: 10, color: p.onGold }}>{t.unread}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                  <View style={{ width: 1, backgroundColor: p.border }} />
                  <Pressable onPress={() => router.push(`/trips/${encodeURIComponent(t.token)}`)} accessibilityRole="button" style={{ flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontFamily: F.body600, fontSize: 13, color: p.textMuted }}>Open trip</Text>
                  </Pressable>
                </View>
              </View>
            </Rise>
          );
        })
      )}
    </Screen>
  );
}
