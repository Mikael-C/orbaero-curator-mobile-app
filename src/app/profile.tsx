import React, { useEffect, useMemo, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Constants from "expo-constants";
import * as LocalAuthentication from "expo-local-authentication";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getApiUrl } from "@/lib/config";
import { dayText } from "@/lib/format";
import { getBiometricPref, getDefaultView, setBiometricPref, setDefaultView } from "@/lib/prefs";
import { useLoad } from "@/lib/useLoad";
import { useTheme, type ThemePref } from "@/theme/ThemeProvider";
import { alpha } from "@/theme/tokens";
import { F, type as TY } from "@/theme/typography";
import { AddClientSheet, ClientCard, type CuratorClient } from "@/components/clients";
import { CuratorDocuments } from "@/components/CuratorDocuments";
import { Icon } from "@/components/icons";
import { Rise, SpinRing } from "@/components/motion";
import { EmptyState, ErrorBanner, IconButton, Mu, Screen, ScreenHeader, SearchInput, SegmentedControl, Sheet, Skeleton, Switch, confirm, initialsOf } from "@/components/ui";

/** 07 Profile: the Curator, Clients and Documents, and settings. */
export default function Profile() {
  const { p, pref, setPref } = useTheme();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { me, user, signOut } = useAuth();
  const [tab, setTab] = useState<"clients" | "documents">(params.tab === "documents" ? "documents" : "clients");
  const clients = useLoad<CuratorClient[]>(() => api.curator.clients(), []);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [bio, setBio] = useState<boolean | null>(null);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [view, setView] = useState<"full" | "referral">("full");
  const [bank, setBank] = useState(false);

  useEffect(() => {
    if (params.tab === "documents" || params.tab === "clients") setTab(params.tab);
  }, [params.tab]);
  useEffect(() => {
    getBiometricPref().then(setBio);
    (async () => {
      try {
        setBioAvailable((await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync()));
      } catch {
        setBioAvailable(false);
      }
    })();
  }, []);
  useEffect(() => {
    if (me?.isPatron) getDefaultView().then((v) => setView(v || me.defaultView));
  }, [me]);

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (clients.data || []).filter((c) => !t || [c.name, c.authorisedPerson, c.assistant, c.email].some((v) => String(v || "").toLowerCase().includes(t)));
  }, [clients.data, q]);
  const name = me?.name || user?.name || "";

  const out = async () => {
    if (await confirm("Sign out of OrbAero on this phone?", { title: "Sign out", ok: "Sign out", danger: true })) await signOut();
  };
  const chooseView = (v: "full" | "referral") => {
    setView(v);
    setDefaultView(v);
    api.curator.savePreferences({ defaultView: v }).catch(() => undefined);
  };
  const chooseTheme = (v: ThemePref) => {
    setPref(v);
    api.curator.savePreferences({ theme: v }).catch(() => undefined);
  };

  const row = (label: string, value: React.ReactNode, onPress?: () => void, first?: boolean, color?: string) => (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => [
        { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingHorizontal: 16, borderTopWidth: first ? 0 : 1, borderTopColor: p.border },
        pressed && { opacity: 0.7 }
      ]}
    >
      <Text style={{ fontFamily: color ? F.body600 : F.body500, fontSize: 14, color: color || p.text }}>{label}</Text>
      {typeof value === "string" ? <Text style={{ fontFamily: F.body500, fontSize: 13, color: p.textMuted, flexShrink: 1, textAlign: "right" }}>{value}</Text> : value}
    </Pressable>
  );

  return (
    <Screen topInset gap={16} refreshing={clients.refreshing} onRefresh={clients.onRefresh}>
      <ScreenHeader title="Profile" />

      <View style={{ flexDirection: "row", alignItems: "center", gap: 16, padding: 16, borderRadius: 24, backgroundColor: p.surface, borderWidth: 1, borderColor: p.border }}>
        <SpinRing size={68}>
          <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: p.scheme === "dark" ? "#0E1630" : p.surface, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontFamily: F.sora700, fontSize: 20, color: p.goldText }}>{initialsOf(name)}</Text>
          </View>
        </SpinRing>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: F.sora600, fontSize: 18, color: p.text }} numberOfLines={1}>
            {name || "Curator"}
          </Text>
          <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted, marginTop: 3 }} numberOfLines={2}>
            {me?.isPatron ? "Patron · " : "Curator · "}
            {me?.agreementSigned ? `agreement signed${me.agreementSignedAt ? ` ${dayText(me.agreementSignedAt)}` : ""}` : "agreement not signed yet"}
          </Text>
        </View>
        <IconButton icon="card" label="Show Curator card" square tint={alpha(p.gold, 0.14)} color={p.gold} onPress={() => router.push("/wallet")} />
      </View>

      <SegmentedControl
        soft
        value={tab}
        onChange={setTab}
        options={[
          { value: "clients", label: "Clients" },
          { value: "documents", label: "Documents", dot: Boolean(me && !me.agreementSigned) }
        ]}
      />

      {tab === "clients" ? (
        <View style={{ gap: 10 }}>
          <SearchInput value={q} onChangeText={setQ} placeholder="Search my clients" />
          {clients.error && !clients.data ? <ErrorBanner text={clients.error} onRetry={() => clients.reload()} /> : null}
          {!clients.data && !clients.error ? <Skeleton rows={2} height={150} /> : null}
          {clients.data && rows.length === 0 ? <EmptyState text={q ? "No client matches." : "No clients yet"} /> : null}
          {rows.map((c, i) => (
            <Rise key={c.id} index={i}>
              <ClientCard c={c} />
            </Rise>
          ))}
          <Pressable
            onPress={() => setAdding(true)}
            accessibilityRole="button"
            style={{ minHeight: 56, borderRadius: 20, borderWidth: 1.5, borderStyle: "dashed", borderColor: alpha(p.gold, 0.5), alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ fontFamily: F.body700, fontSize: 14, color: p.gold }}>+ Add client</Text>
          </Pressable>
        </View>
      ) : (
        <CuratorDocuments />
      )}

      <View style={{ borderRadius: 20, backgroundColor: p.surface, overflow: "hidden", borderWidth: 1, borderColor: p.border }}>
        {me?.isPatron
          ? row("Open the app in", <Text style={{ fontFamily: F.body700, fontSize: 13, color: p.gold }}>{view === "referral" ? "Referral view ›" : "Full view ›"}</Text>, () => chooseView(view === "full" ? "referral" : "full"), true)
          : null}
        {row("Notifications", "Quotes, payments, flights", () => router.push("/notifications"), !me?.isPatron)}
        {row("Push notifications", "Phone settings ›", () => Linking.openSettings())}
        {row("Payout bank details", "›", () => setBank(true))}
        {bioAvailable ? row("Unlock with Face ID or fingerprint", <Switch value={Boolean(bio)} onChange={(v) => (setBio(v), setBiometricPref(v))} label="Unlock with Face ID or fingerprint" />) : null}
        <View style={{ paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: p.border, gap: 10 }}>
          <Text style={{ fontFamily: F.body500, fontSize: 14, color: p.text }}>Appearance</Text>
          <SegmentedControl
            height={40}
            value={pref}
            onChange={chooseTheme}
            options={[
              { value: "system", label: "Phone" },
              { value: "dark", label: "Dark" },
              { value: "light", label: "Light" }
            ]}
          />
        </View>
        {row("Earnings and payouts", "›", () => router.push("/earnings"))}
        {row("Find by reference", "›", () => router.push("/search"))}
        {row("Server settings", "›", () => router.push("/server"))}
        {row("Sign out", "", out, false, p.amber)}
      </View>
      <Mu style={{ textAlign: "center" }}>
        OrbAero {Constants.expoConfig?.version || ""} · {getApiUrl().replace(/^https?:\/\//, "")} · OrbAero GmbH
      </Mu>

      <AddClientSheet
        visible={adding}
        onClose={() => setAdding(false)}
        onSaved={(id) => {
          setAdding(false);
          clients.reload("silent");
          router.push(`/clients/${encodeURIComponent(id)}`);
        }}
      />
      <Sheet visible={bank} title="Payout bank details" onClose={() => setBank(false)}>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center", marginBottom: 14 }}>
          <Icon name="lock" size={20} color={p.sky} />
          <Text style={{ flex: 1, fontFamily: F.body500, fontSize: 14, color: p.text }}>
            Commission is paid by bank transfer to the account on your Curator agreement. To change it, send the new details to the desk; they confirm it with you before the next payout.
          </Text>
        </View>
        <Pressable
          onPress={() => {
            setBank(false);
            router.push("/conversation/GEN");
          }}
          accessibilityRole="button"
          style={{ minHeight: 52, borderRadius: 16, backgroundColor: p.gold, alignItems: "center", justifyContent: "center" }}
        >
          <Text style={{ fontFamily: F.body700, fontSize: 14, color: p.onGold }}>Message the desk</Text>
        </Pressable>
      </Sheet>
    </Screen>
  );
}
