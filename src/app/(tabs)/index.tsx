import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { money, plural, refText } from "@/lib/format";
import { placesOf } from "@/lib/places";
import { getDefaultView } from "@/lib/prefs";
import type { RequestRow, TripRow } from "@/lib/status";
import { useLoad } from "@/lib/useLoad";
import { useTheme } from "@/theme/ThemeProvider";
import { alpha } from "@/theme/tokens";
import { F, type as TY } from "@/theme/typography";
import { useBellCount } from "@/components/header";
import { Icon, type IconName } from "@/components/icons";
import { Countdown, LiveDot, RadarSweep, Rise, RouteArc } from "@/components/motion";
import { Avatar, ErrorBanner, GradientButton, IconButton, PillButton, Screen, SegmentedControl, Skeleton } from "@/components/ui";

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};
const WEEK = 7 * 24 * 3600 * 1000;
const tripTime = (t: TripRow) => new Date(t.flightAt || t.departure || 0).getTime() || 0;

/** 01 Home: greeting, tokens, bell; next departure; next steps; quick actions; pipeline and commission on the way. */
export default function Home() {
  const { p } = useTheme();
  const { width } = useWindowDimensions();
  const { me, user } = useAuth();
  const unread = useBellCount();
  const reqs = useLoad<{ rows: RequestRow[]; counts: Record<string, number> }>(() => api.curator.requests(), []);
  const trips = useLoad<TripRow[]>(() => api.curator.trips(), []);
  const earnings = useLoad<{ rows: { amount: number; currency: string; status: string }[]; currency: string }>(() => api.curator.earnings(), []);
  const name = String(me?.name || user?.name || "").trim();
  const first = name.split(" ")[0];

  // Patrons who chose the referral view open there
  const routed = useRef(false);
  useEffect(() => {
    if (routed.current || !me) return;
    routed.current = true;
    if (!me.isPatron) return;
    getDefaultView().then((local) => {
      if ((local || me.defaultView) === "referral") router.push("/referral");
    });
  }, [me]);

  const upcoming = useMemo(
    () => (trips.data || []).filter((t) => t.status !== "Cancelled" && t.status !== "Flown").sort((a, b) => tripTime(a) - tripTime(b)),
    [trips.data]
  );
  const next = upcoming[0];

  const steps = useMemo(() => {
    const out: { icon: IconName; tone: "amber" | "gold" | "sky"; title: string; sub: string; action: string; href: string }[] = [];
    (trips.data || []).forEach((t) => {
      if (t.status === "Cancelled" || t.status === "Flown") return;
      const href = `/trips/${encodeURIComponent(t.token)}`;
      if (t.missingPassports > 0)
        out.push({ icon: "passport", tone: "amber", title: "Passport details missing", sub: `${plural(t.missingPassports, "passenger")} · due 48 h before departure`, action: "Fix", href: `${href}?tab=passengers` });
      if (t.open && t.open > 0) out.push({ icon: "payment", tone: "gold", title: `${money(t.open, t.currency)} payment open`, sub: `${t.client || refText(t.ref)} · nudge your client`, action: "Remind", href: `${href}?tab=payment&remind=1` });
    });
    (reqs.data?.rows || []).forEach((r) => {
      const href = r.requestId ? `/requests/${encodeURIComponent(r.requestId)}` : r.deal?.quoteId ? `/quotes/${encodeURIComponent(r.deal.quoteId)}` : "";
      if (!href) return;
      const state = r.deal?.state || "";
      if (state === "agreement_sent")
        out.push({ icon: "doc", tone: "amber", title: "Agreement ready", sub: `${refText(r.ref)} · send the signing link`, action: "Open", href: r.deal?.quoteId ? `/quotes/${encodeURIComponent(r.deal.quoteId)}` : href });
      else if (r.status === "quoted" && r.canConfirm) out.push({ icon: "doc", tone: "sky", title: (r.options || 0) > 1 ? "Options ready" : "Quote ready", sub: `${refText(r.ref)} · review with your client`, action: "Open", href });
      else if (r.canUploadSigned) out.push({ icon: "upload", tone: "amber", title: "Upload the signed agreement", sub: refText(r.ref), action: "Open", href });
    });
    if (me && !me.agreementSigned) out.unshift({ icon: "doc", tone: "amber", title: "Sign your Curator agreement", sub: "Requests open once it is signed", action: "Sign", href: "/profile?tab=documents" });
    return out;
  }, [reqs.data, trips.data, me]);

  const counts = reqs.data?.counts || {};
  const pipeline = [
    { key: "waiting", label: "Waiting for quote", n: counts.waiting ?? (reqs.data?.rows || []).filter((r) => r.status === "waiting").length, color: p.goldText },
    { key: "quoted", label: "Quoted", n: counts.quoted ?? (reqs.data?.rows || []).filter((r) => r.status === "quoted").length, color: p.text },
    { key: "confirmed", label: "Client accepted", n: counts.confirmed ?? (reqs.data?.rows || []).filter((r) => r.status === "confirmed").length, color: p.sky }
  ];
  const onTheWay = (earnings.data?.rows || []).filter((r) => r.status !== "paid").reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const cur = earnings.data?.currency || earnings.data?.rows?.[0]?.currency || "EUR";

  const refreshing = reqs.refreshing || trips.refreshing;
  const error = reqs.error && !reqs.data ? reqs.error : trips.error && !trips.data ? trips.error : null;
  const tint = (tone: "amber" | "gold" | "sky") => (tone === "amber" ? p.amber : tone === "sky" ? p.sky : p.gold);
  const cardW = width - 40 - 2 - 36;

  return (
    <Screen
      tabs
      topInset
      glow
      gap={18}
      refreshing={refreshing}
      onRefresh={() => {
        reqs.onRefresh();
        trips.onRefresh();
        earnings.onRefresh();
      }}
    >
      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Pressable onPress={() => router.push("/profile")} accessibilityRole="button" accessibilityLabel="Your profile">
          <Avatar name={name || "OrbAero"} size={44} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: F.body500, fontSize: 12, letterSpacing: 0.7, textTransform: "uppercase", color: p.textMuted }}>{greeting()}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}>
            <Text style={{ fontFamily: F.sora600, fontSize: 22, color: p.text, flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} accessibilityRole="header">
              {first || "Curator"}
            </Text>
            {me?.isPatron ? (
              <View style={{ paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8, backgroundColor: alpha(p.gold, 0.16) }}>
                <Text style={{ fontFamily: F.body700, fontSize: 10, letterSpacing: 0.5, textTransform: "uppercase", color: p.goldText }}>Patron</Text>
              </View>
            ) : null}
          </View>
        </View>
        <Pressable
          onPress={() => router.push("/wallet")}
          accessibilityRole="button"
          accessibilityLabel={`Tokens, ${me ? me.tokens : "loading"}. Open wallet`}
          style={{ height: 36, minWidth: 44, paddingHorizontal: 10, borderRadius: 18, backgroundColor: alpha(p.gold, 0.14), borderWidth: 1, borderColor: alpha(p.gold, 0.35), flexDirection: "row", alignItems: "center", gap: 6 }}
        >
          <Icon name="token" size={16} color={p.goldText} strokeWidth={2} />
          <Text style={{ fontFamily: F.mono700, fontSize: 14, color: p.goldText }}>{me ? me.tokens : "–"}</Text>
        </Pressable>
        <IconButton icon="bell" label="Notifications" badge={unread} onPress={() => router.push("/notifications")} />
      </View>

      {me?.isPatron ? (
        <SegmentedControl
          height={40}
          value="full"
          onChange={(v) => v === "referral" && router.push("/referral")}
          options={[
            { value: "full", label: "Full view" },
            { value: "referral", label: "Referral view" }
          ]}
        />
      ) : null}

      {error ? <ErrorBanner text={error} onRetry={() => (reqs.reload(), trips.reload())} /> : null}

      {/* Next departure */}
      {trips.loading && !trips.data ? (
        <Skeleton rows={1} height={250} />
      ) : next ? (
        <Rise>
          <NextDeparture trip={next} width={cardW} />
        </Rise>
      ) : (
        <Rise>
          <LinearGradient colors={[alpha(p.gold, 0.9), alpha(p.sky, 0.35), alpha(p.text, 0.06)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 28, padding: 1 }}>
            <LinearGradient colors={[p.heroFrom, p.heroTo]} start={{ x: 0, y: 0 }} end={{ x: 0.4, y: 1 }} style={{ borderRadius: 27, padding: 18, gap: 12 }}>
              <Text style={[TY.label, { color: p.textMuted }]}>Next departure</Text>
              <Text style={{ fontFamily: F.sora600, fontSize: 18, color: p.text }}>No flights booked yet</Text>
              <Text style={{ fontFamily: F.body500, fontSize: 13, color: p.textMuted }}>Send a request and the desk sources the aircraft.</Text>
              <GradientButton title="New request" icon="plane" compact onPress={() => router.push("/requests/new")} />
            </LinearGradient>
          </LinearGradient>
        </Rise>
      )}

      {/* Next steps */}
      {steps.length ? (
        <View style={{ gap: 10 }}>
          <Text style={[TY.section, { color: p.text }]}>
            Your next steps <Text style={{ color: p.amber }}>· {steps.length}</Text>
          </Text>
          {steps.slice(0, 6).map((s, i) => (
            <Rise key={`${s.href}-${i}`} index={i + 1}>
              <Pressable
                onPress={() => router.push(s.href as Href)}
                accessibilityRole="button"
                accessibilityLabel={`${s.title}. ${s.sub}. ${s.action}`}
                style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 20, backgroundColor: p.surface, borderWidth: 1, borderColor: p.border }, pressed && { opacity: 0.85 }]}
              >
                <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: alpha(tint(s.tone), 0.16), alignItems: "center", justifyContent: "center" }}>
                  <Icon name={s.icon} size={20} color={tint(s.tone)} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontFamily: F.body600, fontSize: 14, color: p.text }} numberOfLines={1}>
                    {s.title}
                  </Text>
                  <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted, marginTop: 2 }} numberOfLines={1}>
                    {s.sub}
                  </Text>
                </View>
                <PillButton title={s.action} onPress={() => router.push(s.href as Href)} />
              </Pressable>
            </Rise>
          ))}
        </View>
      ) : null}

      {/* Quick actions */}
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        {(
          [
            { label: "Request", icon: "plus", href: "/requests/new", gold: true, a11y: "New request" },
            { label: "Estimate", icon: "chart", href: "/estimate", a11y: "Estimate, uses no token" },
            { label: "Clients", icon: "clients", href: "/profile?tab=clients", a11y: "Clients" },
            { label: "My card", icon: "card", href: "/wallet", a11y: "My Curator card" }
          ] as { label: string; icon: IconName; href: string; gold?: boolean; a11y: string }[]
        ).map((q) => (
          <Pressable key={q.label} onPress={() => router.push(q.href as Href)} accessibilityRole="button" accessibilityLabel={q.a11y} style={{ alignItems: "center", gap: 6, width: "23%" }}>
            {q.gold ? (
              <LinearGradient colors={[p.gold, p.amber]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 56, height: 56, borderRadius: 18, alignItems: "center", justifyContent: "center" }}>
                <Icon name={q.icon} size={22} color={p.onGold} strokeWidth={2.2} />
              </LinearGradient>
            ) : (
              <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: p.surface, alignItems: "center", justifyContent: "center" }}>
                <Icon name={q.icon} size={22} color={p.sky} />
              </View>
            )}
            <Text style={{ fontFamily: F.body600, fontSize: 11, color: p.text }}>{q.label}</Text>
          </Pressable>
        ))}
      </View>

      {/* Pipeline */}
      <View style={{ borderRadius: 22, backgroundColor: p.surface, padding: 16, gap: 12, borderWidth: 1, borderColor: p.border }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={[TY.section, { color: p.text }]}>Pipeline</Text>
          <PillButton title="See all" tone="muted" onPress={() => router.push("/requests")} />
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {pipeline.map((x) => (
            <Pressable
              key={x.key}
              onPress={() => router.push(`/requests?filter=${x.key}` as Href)}
              accessibilityRole="button"
              accessibilityLabel={`${x.n} ${x.label}. See all`}
              style={{ flex: 1, borderRadius: 16, backgroundColor: p.background, padding: 12, minHeight: 72 }}
            >
              <Text style={{ fontFamily: F.sora700, fontSize: 24, color: x.color }}>{reqs.data ? x.n : "–"}</Text>
              <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted, marginTop: 2 }}>{x.label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: 1, borderTopColor: p.border, paddingTop: 12 }}>
          <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }}>Commission on the way</Text>
          <Text style={{ fontFamily: F.mono700, fontSize: 15, color: p.green }}>{earnings.data ? money(onTheWay, cur) : "–"}</Text>
        </View>
      </View>
    </Screen>
  );
}

/** The next-departure card: route arc, codes and cities, date line and the wheels-up countdown (within 7 days). */
function NextDeparture({ trip, width }: { trip: TripRow; width: number }) {
  const { p } = useTheme();
  const places = placesOf(trip.route);
  const a = places[0];
  const b = places.length === 3 && places[0].code === places[2].code ? places[1] : places[places.length - 1];
  const at = tripTime(trip);
  const soon = at > Date.now() && at - Date.now() < WEEK;
  const detail = [refText(trip.ref), trip.aircraft, trip.passengers ? `${trip.passengers} pax` : ""].filter(Boolean).join(" · ");
  return (
    <Pressable onPress={() => router.push(`/trips/${encodeURIComponent(trip.token)}`)} accessibilityRole="button" accessibilityLabel={`Next departure ${a?.city || a?.code} to ${b?.city || b?.code}. ${trip.flight}`}>
      <LinearGradient colors={[alpha(p.gold, 0.9), alpha(p.sky, 0.35), alpha(p.text, 0.06)]} locations={[0, 0.45, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 28, padding: 1 }}>
        <LinearGradient colors={[p.heroFrom, p.heroTo]} start={{ x: 0, y: 0 }} end={{ x: 0.4, y: 1 }} style={{ borderRadius: 27, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 16, overflow: "hidden" }}>
          <View style={{ position: "absolute", right: -60, top: -60 }} pointerEvents="none">
            <RadarSweep size={200} color={p.sky} duration={6000} border={false} strength={0.12} />
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={[TY.label, { letterSpacing: 1.6, color: p.textMuted }]}>Next departure</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <LiveDot color={p.sky} />
              <Text style={{ fontFamily: F.body600, fontSize: 12, color: p.sky }}>{trip.status === "Paid" ? "Paid" : "Booked"}</Text>
            </View>
          </View>
          <View style={{ height: 118, marginTop: 6 }}>
            <RouteArc width={width} height={110} />
            <View style={{ position: "absolute", left: 0, bottom: 0 }}>
              <Text style={{ fontFamily: F.sora700, fontSize: 34, color: p.text, letterSpacing: 0.6 }}>{a?.code || "—"}</Text>
              <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }}>{a?.city || ""}</Text>
            </View>
            <View style={{ position: "absolute", right: 0, bottom: 0, alignItems: "flex-end" }}>
              <Text style={{ fontFamily: F.sora700, fontSize: 34, color: p.text, letterSpacing: 0.6 }}>{b?.code || "—"}</Text>
              <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }}>{b?.city || ""}</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 14, gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: F.body600, fontSize: 13, color: p.text }} numberOfLines={1}>
                {trip.flight || "—"}
              </Text>
              <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted, marginTop: 3 }} numberOfLines={1}>
                {detail}
              </Text>
            </View>
            {soon ? (
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ fontFamily: F.body600, fontSize: 10, letterSpacing: 1.2, textTransform: "uppercase", color: p.textMuted, marginBottom: 4 }}>Wheels up in</Text>
                <Countdown to={at} />
              </View>
            ) : null}
          </View>
        </LinearGradient>
      </LinearGradient>
    </Pressable>
  );
}
