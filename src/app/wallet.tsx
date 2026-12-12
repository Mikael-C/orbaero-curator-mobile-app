import React, { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getWebUrl, webLink } from "@/lib/config";
import { emit } from "@/lib/events";
import { TOKEN_BUNDLES, dayShort, money, plural } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { useTheme } from "@/theme/ThemeProvider";
import { F, type as TY } from "@/theme/typography";
import { CuratorCard } from "@/components/CuratorCard";
import { CountUp, Rise } from "@/components/motion";
import { ErrorBanner, GradientButton, Mu, Notice, PillButton, Screen, ScreenHeader, Skeleton, toast } from "@/components/ui";

interface Bundle {
  tokens: number;
  price: number;
  currency?: string;
  symbol?: string;
  savePct: number;
}
interface TokenData {
  balance: number;
  buckets: { monthly: number; free: number; paid: number };
  monthlyExpires: string;
  single?: Bundle;
  bundles?: Bundle[];
  cardPayments: boolean;
}
interface Earnings {
  rows: { id: string; trip: string; token: string; client: string; amount: number; currency: string; status: string; statusLabel: string; paidAt: string | null }[];
  totals: { earnedThisYear: number; withTheMd: number; paidOut: number; upcoming: number };
  currency: string;
}

/** 06 Wallet: Curator card (flips to the verify code), token balance with bundles, earnings with payout progress. */
export default function Wallet() {
  const { p } = useTheme();
  const { me } = useAuth();
  const tokens = useLoad<TokenData>(() => api.curator.tokens(), []);
  const earnings = useLoad<Earnings>(() => api.curator.earnings(), []);
  const [pick, setPick] = useState(1);
  const [buying, setBuying] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  const d = tokens.data;
  const options: Bundle[] = d ? [...(d.single ? [d.single] : []), ...(d.bundles || [])] : [];
  const bundles = options.length ? options : TOKEN_BUNDLES;
  useEffect(() => {
    if (pick >= bundles.length) setPick(0);
  }, [bundles.length, pick]);
  const chosen = bundles[pick] || bundles[0];
  const cur = (chosen as Bundle)?.currency || "EUR";

  const buy = async () => {
    if (!chosen || buying) return;
    if (d?.cardPayments && !getWebUrl()) {
      setNotice({ tone: "bad", text: "Set the web portal address in Server settings first: the payment page returns there." });
      return;
    }
    setBuying(true);
    setNotice(null);
    try {
      const res = await api.curator.buyTokens(chosen.tokens);
      if (res?.data?.checkoutUrl) {
        await WebBrowser.openBrowserAsync(res.data.checkoutUrl);
        if (res.data.purchaseId) {
          const c = await api.curator.checkPurchase(res.data.purchaseId);
          if (c?.data?.status === "paid") {
            toast(`${c.data.added || chosen.tokens} tokens added.`);
            emit("tokens-changed");
            tokens.reload("silent");
          } else setNotice({ tone: "bad", text: "The payment is not confirmed yet. Pull down to refresh in a moment." });
        }
        return;
      }
      toast(`${plural(chosen.tokens, "token")} added to your balance.`);
      emit("tokens-changed");
      tokens.reload("silent");
    } catch (err: any) {
      setNotice({ tone: "bad", text: err?.message || "The purchase could not be completed." });
    } finally {
      setBuying(false);
    }
  };

  const latest = (earnings.data?.rows || [])[0];
  const step = latest ? (latest.status === "paid" ? 4 : latest.status === "authorised" ? 3 : latest.status === "ready" ? 2 : 1) : 0;
  const verifyUrl = me?.verifyCode ? webLink(`/v/${encodeURIComponent(me.verifyCode)}`) : "";
  const monthly = d?.buckets?.monthly ?? 0;
  const paid = (d?.buckets?.paid ?? 0) + (d?.buckets?.free ?? 0);

  return (
    <Screen
      topInset
      glow
      gap={18}
      refreshing={tokens.refreshing || earnings.refreshing}
      onRefresh={() => {
        tokens.onRefresh();
        earnings.onRefresh();
      }}
    >
      <ScreenHeader title="Wallet" />
      <CuratorCard name={me?.name || ""} verifyUrl={verifyUrl} />

      <Rise>
        <View style={{ borderRadius: 24, backgroundColor: p.surface, padding: 18, gap: 14, borderWidth: 1, borderColor: p.border }}>
          {tokens.error && !d ? <ErrorBanner text={tokens.error} onRetry={() => tokens.reload()} /> : null}
          {!d && !tokens.error ? (
            <Skeleton rows={1} height={120} />
          ) : (
            <>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
                <View>
                  <Text style={[TY.label, { color: p.textMuted }]}>Token balance</Text>
                  <CountUp value={d?.balance ?? me?.tokens ?? 0} style={{ fontFamily: F.sora700, fontSize: 40, lineHeight: 44, color: p.goldText, marginTop: 4 }} />
                </View>
                <Text style={{ fontFamily: F.body500, fontSize: 11, lineHeight: 18, color: p.textMuted, textAlign: "right" }}>
                  1 token per leg{"\n"}Paid tokens never expire
                </Text>
              </View>
              <View style={{ flexDirection: "row", height: 8, borderRadius: 4, overflow: "hidden", gap: 2 }} accessibilityLabel={`${monthly} monthly, ${paid} paid`}>
                <View style={{ flex: monthly ? Math.max(monthly, (monthly + paid) / 40) : paid ? 0.001 : 1, backgroundColor: p.sky }} />
                <View style={{ flex: paid || 0.001, backgroundColor: p.gold }} />
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }}>
                  <Text style={{ fontFamily: F.body700, color: p.sky }}>{monthly}</Text> monthly{d?.monthlyExpires ? ` · expires ${d.monthlyExpires}` : ""}
                </Text>
                <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }}>
                  <Text style={{ fontFamily: F.body700, color: p.goldText }}>{paid}</Text> paid
                </Text>
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {bundles.map((b, i) => {
                  const on = i === pick;
                  return (
                    <Pressable
                      key={b.tokens}
                      onPress={() => setPick(i)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`${plural(b.tokens, "token")}, ${money(b.price, (b as Bundle).currency || "EUR")}${b.savePct ? `, save ${b.savePct} %` : ""}`}
                      style={{ width: "48.5%", minHeight: 72, padding: 12, borderRadius: 16, backgroundColor: on ? p.chipOnBg : p.background, borderWidth: on ? 0 : 1, borderColor: p.divider }}
                    >
                      <Text style={{ fontFamily: F.sora700, fontSize: 18, color: on ? p.chipOnText : p.text }}>{plural(b.tokens, "token")}</Text>
                      <Text style={{ fontFamily: F.body500, fontSize: 12, color: on ? p.chipOnText : p.text, opacity: 0.8 }}>{money(b.price, (b as Bundle).currency || "EUR")}</Text>
                      {b.savePct ? <Text style={{ fontFamily: F.body700, fontSize: 10, color: on ? p.chipOnText : p.text, opacity: 0.85, marginTop: 2 }}>Save {b.savePct}%</Text> : null}
                    </Pressable>
                  );
                })}
              </View>
              <GradientButton title={buying ? "Opening payment…" : `Buy ${plural(chosen.tokens, "token")} · ${money(chosen.price, cur)}`} compact onPress={buy} disabled={buying} busy={buying} />
              {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
              <PillButton title="Token history" tone="muted" onPress={() => router.push("/tokens")} style={{ alignSelf: "flex-start" }} />
            </>
          )}
        </View>
      </Rise>

      <Rise index={1}>
        <View style={{ borderRadius: 24, backgroundColor: p.surface, padding: 18, gap: 14, borderWidth: 1, borderColor: p.border }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={[TY.section, { color: p.text }]}>Earnings</Text>
            <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }}>This year {money(earnings.data?.totals?.paidOut ?? 0, earnings.data?.currency || "EUR")} paid</Text>
          </View>
          {!earnings.data ? (
            earnings.error ? <ErrorBanner text={earnings.error} onRetry={() => earnings.reload()} /> : <Skeleton rows={1} height={80} />
          ) : latest ? (
            <>
              <Pressable onPress={() => router.push("/earnings")} accessibilityRole="button" style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: F.mono500, fontSize: 12, color: p.textMuted }} numberOfLines={1}>
                    {latest.id} · {latest.trip}
                  </Text>
                  <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted, marginTop: 2 }}>{latest.client}</Text>
                </View>
                <Text style={{ fontFamily: F.sora700, fontSize: 24, color: p.green }}>{money(latest.amount, latest.currency)}</Text>
              </Pressable>
              <View style={{ flexDirection: "row", gap: 6 }} accessibilityLabel={`Payout step ${step} of 4`}>
                {["Booked", "Flown + paid", "+7 days · MD", "Paid out"].map((label, i) => (
                  <View key={label} style={{ flex: 1, gap: 6 }}>
                    <View style={{ height: 5, borderRadius: 3, backgroundColor: i < step ? p.green : p.track }} />
                    <Text style={{ fontFamily: F.body500, fontSize: 10, color: i < step ? p.text : p.textMuted }}>{label}</Text>
                  </View>
                ))}
              </View>
              {latest.paidAt ? <Mu>Paid {dayShort(latest.paidAt)}</Mu> : null}
              <PillButton title="All payouts" tone="muted" onPress={() => router.push("/earnings")} style={{ alignSelf: "flex-start" }} />
            </>
          ) : (
            <Mu>No payouts yet. Your commission shows here once a trip is booked.</Mu>
          )}
        </View>
      </Rise>
    </Screen>
  );
}
