import React, { useMemo } from "react";
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { refText, type Ref } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { Actions, Button, Card, H1, LinkText, LoadState, Mu, Notice, Pill, RefId, Row, Screen, Sub, T } from "@/components/ui";

type Row_ = {
  id: string;
  kind: "request" | "quote" | "trip";
  ref: Ref;
  requestId: string | null;
  action: { label: string; href?: string } | null;
  deal?: { state: string; quoteId?: string; agreementRef?: Ref };
  canConfirm?: boolean;
  canUploadSigned?: boolean;
  options?: number;
};
type TripRow = { token: string; ref: Ref; route: string; flight: string; flightAt?: string | null; departure?: string | null; status: string; open: number | null; missingPassports: number };

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};
const tone = (s: string) => (s === "Paid" ? "ok" : s === "Booked" ? "warn" : s === "Cancelled" ? "bad" : "gr");

/** Curator Home (web: CuratorHomeView): greeting, tier, your next steps and upcoming trips. */
export default function Home() {
  const { me, user } = useAuth();
  const reqs = useLoad<{ rows: Row_[] }>(() => api.curator.requests(), []);
  const trips = useLoad<TripRow[]>(() => api.curator.trips(), []);
  const name = String(me?.name || user?.name || "").split(" ")[0];
  const tier = me?.tier || "";

  const todo = useMemo(() => {
    const out: { text: string; ref: string; href: string }[] = [];
    (reqs.data?.rows || []).forEach((r) => {
      const href = r.deal?.quoteId ? `/quotes/${encodeURIComponent(r.deal.quoteId)}` : r.requestId ? `/requests/${encodeURIComponent(r.requestId)}` : "";
      if (!href) return;
      const state = r.deal?.state || "";
      if (state === "agreement_sent") out.push({ text: "Agreement ready · send the signing link to your client", ref: r.deal?.agreementRef ? refText(r.deal.agreementRef) : refText(r.ref), href });
      else if (state === "quoted" && r.canConfirm) out.push({ text: (r.options || 0) > 1 ? "Options ready · ask your client to choose" : "Quote ready · confirm with your client", ref: refText(r.ref), href });
      else if (r.canUploadSigned) out.push({ text: "Upload the signed agreement", ref: refText(r.ref), href });
    });
    (trips.data || []).forEach((t) => {
      if (t.status === "Cancelled" || t.status === "Flown") return;
      const href = `/trips/${encodeURIComponent(t.token)}`;
      if (t.missingPassports > 0) out.push({ text: `Passport details missing (${t.missingPassports})`, ref: refText(t.ref), href });
      if (t.open && t.open > 0) out.push({ text: "Payment open · remind your client", ref: refText(t.ref), href });
    });
    return out;
  }, [reqs.data, trips.data]);

  const upcoming = useMemo(
    () =>
      (trips.data || [])
        .filter((t) => t.status !== "Cancelled" && t.status !== "Flown")
        .sort((a, b) => new Date(a.flightAt || a.departure || 0).getTime() - new Date(b.flightAt || b.departure || 0).getTime()),
    [trips.data]
  );

  const refreshing = reqs.refreshing || trips.refreshing;
  return (
    <Screen
      refreshing={refreshing}
      onRefresh={() => {
        reqs.onRefresh();
        trips.onRefresh();
      }}
    >
      <H1>
        {greeting()}
        {name ? `, ${name}` : ""}
      </H1>
      <Sub>
        {tier ? `${tier} Curator` : "Curator"}
        {tier === "Founding" ? " · your requests and card-scan clients go to the desk" : ""}
      </Sub>
      {me && !me.agreementSigned ? (
        <Notice tone="warn">
          <T>
            <T bold>Practice account.</T> You can explore with sample data. Real requests open once your Curator agreement is signed.{" "}
            <LinkText onPress={() => router.push("/documents")}>Read and sign the agreement</LinkText>
          </T>
        </Notice>
      ) : null}
      <Actions style={{ marginBottom: 12 }}>
        <Button title="New request" variant="gold" onPress={() => router.push("/requests/new")} />
        <Button title="Price estimate" onPress={() => router.push("/estimate")} />
      </Actions>

      <Card title="Your next steps">
        {reqs.loading && !reqs.data ? (
          <LoadState loading error={null} />
        ) : reqs.error && !reqs.data ? (
          <LoadState loading={false} error={reqs.error} onRetry={() => reqs.reload()} />
        ) : todo.length ? (
          todo.map((t, i) => (
            <Row
              key={i}
              first={i === 0}
              onPress={() => router.push(t.href as Href)}
              label={
                <View>
                  <T>{t.text}</T>
                  <RefId value={t.ref} size={13} />
                </View>
              }
              value={<Button title="Open" variant="primary" small onPress={() => router.push(t.href as Href)} />}
            />
          ))
        ) : (
          <Mu>Nothing waiting on you.</Mu>
        )}
      </Card>

      <Card title="Upcoming trips">
        {trips.loading && !trips.data ? (
          <LoadState loading error={null} />
        ) : trips.error && !trips.data ? (
          <LoadState loading={false} error={trips.error} onRetry={() => trips.reload()} />
        ) : upcoming.length ? (
          upcoming.map((t, i) => (
            <Row
              key={t.token}
              first={i === 0}
              onPress={() => router.push(`/trips/${encodeURIComponent(t.token)}`)}
              label={
                <View>
                  <RefId value={t.ref} />
                  <Mu>{[t.route, t.flight].filter(Boolean).join(" · ")}</Mu>
                </View>
              }
              value={<Pill tone={tone(t.status)}>{t.status}</Pill>}
            />
          ))
        ) : (
          <Mu>None yet.</Mu>
        )}
      </Card>
    </Screen>
  );
}
