import React from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { api } from "@/lib/api";
import { money, type Ref } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { Card, H1, LoadState, Mu, Pill, RefId, Screen, T } from "@/components/ui";
import { MessageDeskLink } from "@/components/curator";
import { C } from "@/components/theme";

interface TripRow {
  token: string;
  ref: Ref;
  title: string;
  client: string;
  route: string;
  flight: string;
  status: "Booked" | "Paid" | "Flown" | "Cancelled";
  price: number;
  currency: string;
  open: number | null;
  missingPassports: number;
  threadKey?: string;
  unread?: number;
}

/** Trips (web: AgentTripsListView): booked trips only, with the open balance and missing passports. */
export default function Trips() {
  const { data, error, loading, reload, refreshing, onRefresh } = useLoad<TripRow[]>(() => api.curator.trips(), []);
  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <H1>Trips</H1>
      <Mu style={{ marginBottom: 12 }}>A trip shows here once the desk has confirmed the signed charter agreement.</Mu>
      {!data ? (
        <LoadState loading={loading} error={error} onRetry={() => reload()} />
      ) : data.length === 0 ? (
        <Card>
          <Mu>No trips yet.</Mu>
        </Card>
      ) : (
        data.map((t) => (
          <Card key={t.token}>
            <View style={{ gap: 4 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <T onPress={() => router.push(`/trips/${encodeURIComponent(t.token)}`)}>
                  <RefId value={t.ref} />
                </T>
                <Pill tone={t.status === "Paid" ? "ok" : t.status === "Booked" ? "warn" : t.status === "Cancelled" ? "bad" : "gr"}>{t.status}</Pill>
              </View>
              <T>{t.client}</T>
              <Mu>{[t.route, t.flight || "—"].filter(Boolean).join(" · ")}</Mu>
              {t.missingPassports ? <Mu style={{ color: C.amber }}>{t.missingPassports} passport{t.missingPassports === 1 ? "" : "s"} missing</Mu> : null}
              <Mu>Open: {t.open === null ? "—" : money(t.open, t.currency, 2)}</Mu>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10 }}>
              <T onPress={() => router.push(`/trips/${encodeURIComponent(t.token)}`)} style={{ color: C.blue, textDecorationLine: "underline" }}>
                Open trip
              </T>
              <MessageDeskLink threadKey={t.threadKey || `TRI-${t.token}`} unread={t.unread} />
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}
