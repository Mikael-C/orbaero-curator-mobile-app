import React from "react";
import { Text, View } from "react-native";
import { router, type Href } from "expo-router";
import Constants from "expo-constants";
import { useAuth } from "@/lib/auth";
import { getApiUrl } from "@/lib/config";
import { Card, Mu, Row, Screen, T, confirm } from "@/components/ui";
import { C } from "@/components/theme";

/** The rest of the web portal's menu, the account and sign-out. */
export default function More() {
  const { me, user, signOut } = useAuth();
  const founding = String(me?.tier || "").toLowerCase() === "founding";
  const items: { label: string; sub: string; href: string; show?: boolean }[] = [
    { label: "Clients", sub: "Your clients, authorised persons, notes and follow-ups", href: "/clients" },
    { label: "Earnings", sub: "Your mark-up per trip and payout status", href: "/earnings" },
    { label: "Documents", sub: "Your Curator agreement and documents from the desk", href: "/documents" },
    { label: "Tokens", sub: `Balance ${me ? me.tokens : "–"} · buy tokens`, href: "/tokens" },
    { label: "Price estimate", sub: "A quick client price from public market data", href: "/estimate" },
    { label: "Introductions", sub: "Your card, code and introduced clients", href: "/introductions", show: founding },
    { label: "Notifications", sub: "Everything that happened for you", href: "/notifications" },
    { label: "Search", sub: "Find a request, quote, trip or invoice by its number", href: "/search" }
  ];
  const out = async () => {
    if (await confirm("Sign out of the Curator app on this phone?", { title: "Sign out", ok: "Sign out" })) await signOut();
  };
  return (
    <Screen>
      <Card>
        {items
          .filter((x) => x.show !== false)
          .map((x, i) => (
            <Row
              key={x.href}
              first={i === 0}
              onPress={() => router.push(x.href as Href)}
              label={
                <View>
                  <T bold>{x.label}</T>
                  <Mu>{x.sub}</Mu>
                </View>
              }
              value={<Text style={{ color: C.mute, fontSize: 18 }}>›</Text>}
            />
          ))}
      </Card>
      <Card title="Account">
        <Row first label={<T>{me?.name || user?.name || "—"}</T>} value={<Mu>{me?.tier ? `${me.tier} Curator` : "Curator"}</Mu>} />
        <Row label={<Mu>{me?.email || user?.email || ""}</Mu>} />
        <Row label={<T>Server settings</T>} value={<Text style={{ color: C.mute, fontSize: 18 }}>›</Text>} onPress={() => router.push("/server")} />
        <Row label={<T style={{ color: C.red }}>Sign out</T>} onPress={out} />
      </Card>
      <Mu style={{ textAlign: "center" }}>
        OrbAero Curator {Constants.expoConfig?.version || ""} · {getApiUrl().replace(/^https?:\/\//, "")}
      </Mu>
    </Screen>
  );
}
