import React, { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { dayShort, money } from "@/lib/format";
import { loadPatron, type PatronData } from "@/lib/patron";
import { useLoad } from "@/lib/useLoad";
import { useTheme } from "@/theme/ThemeProvider";
import { alpha } from "@/theme/tokens";
import { F, type as TY } from "@/theme/typography";
import { Rise } from "@/components/motion";
import { ErrorBanner, Mu, Screen, ScreenHeader, SegmentedControl, Skeleton, toast } from "@/components/ui";

/** 11 Referral commission: amount allocated, bank transfer or flight credit, earnings by flight, account and fee. */
export default function Commission() {
  const { p } = useTheme();
  const { me } = useAuth();
  const { data, error, reload, refreshing, onRefresh } = useLoad<PatronData>(() => loadPatron(), []);
  const [pref, setPref] = useState<"bank_transfer" | "flight_credit">("bank_transfer");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (data) setPref(data.preference);
  }, [data]);
  const cur = data?.currency || "EUR";
  const fee = me?.patronFeePct ?? data?.feePct ?? 3;
  const choose = async (v: "bank_transfer" | "flight_credit") => {
    const prev = pref;
    setPref(v);
    setSaving(true);
    try {
      await api.curator.setPayoutPreference(v);
      toast(v === "flight_credit" ? "Future payouts go to flight credit." : "Future payouts go to your bank account.");
    } catch (err: any) {
      setPref(prev);
      toast(err?.status === 404 ? "The payout choice is set by the desk for now. Message the desk to change it." : err?.message || "Your choice could not be saved.", "error");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Screen topInset gap={16} refreshing={refreshing} onRefresh={onRefresh}>
      <ScreenHeader eyebrow="Patron" title="Your commission" />
      {error && !data ? <ErrorBanner text={error} onRetry={() => reload()} /> : null}
      {!data && !error ? <Skeleton rows={3} height={110} /> : null}
      {data ? (
        <>
          <Rise>
            <View style={{ borderRadius: 24, backgroundColor: p.surface, padding: 18, gap: 8 }}>
              <Text style={[TY.label, { color: p.textMuted }]}>Allocated this year</Text>
              <Text style={{ fontFamily: F.sora700, fontSize: 36, color: p.goldText }}>{data.allocated === null ? "—" : money(data.allocated, cur)}</Text>
              <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }}>
                Pending {data.pending === null ? "—" : money(data.pending, cur)} · paid out {data.paid === null ? "—" : money(data.paid, cur)}
              </Text>
            </View>
          </Rise>
          <Rise index={1}>
            <View style={{ borderRadius: 24, backgroundColor: p.surface, padding: 18, gap: 12 }}>
              <Text style={[TY.section, { color: p.text }]}>How you are paid</Text>
              <SegmentedControl
                value={pref}
                onChange={(v) => !saving && choose(v)}
                options={[
                  { value: "bank_transfer", label: "Bank transfer" },
                  { value: "flight_credit", label: "Flight credit" }
                ]}
              />
              {pref === "flight_credit" ? (
                <View style={{ borderRadius: 14, backgroundColor: alpha(p.sky, 0.1), padding: 12, gap: 4 }}>
                  <Text style={{ fontFamily: F.body700, fontSize: 13, color: p.sky }}>+10 % bonus in your first 12 months</Text>
                  <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.text }}>
                    Flight credit is valid for 24 months.{data.credit !== null ? ` Balance ${money(data.credit, cur)}.` : ""}
                  </Text>
                </View>
              ) : (
                <Mu>Paid by bank transfer after the flight, once the client has paid in full and the managing director has authorised it.</Mu>
              )}
              <Mu>Your choice applies to future payouts.</Mu>
            </View>
          </Rise>
          <Rise index={2}>
            <View style={{ gap: 8 }}>
              <Text style={[TY.section, { color: p.text, marginHorizontal: 2 }]}>Earnings by flight</Text>
              {data.flights.length === 0 ? <Mu>Your commission per flight shows here once an introduced client has flown.</Mu> : null}
              {data.flights.map((f, i) => (
                <View key={`${f.ref}-${i}`} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: p.surface }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.mono500, fontSize: 12, color: p.textMuted }}>{f.ref}</Text>
                    <Text style={{ fontFamily: F.body600, fontSize: 14, color: p.text, marginTop: 2 }}>{f.client}</Text>
                    <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }}>
                      {dayShort(f.date)} · {f.status}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: F.mono700, fontSize: 15, color: p.green }}>{money(f.amount, cur)}</Text>
                </View>
              ))}
            </View>
          </Rise>
          <Rise index={3}>
            <View style={{ borderRadius: 20, backgroundColor: p.surface, overflow: "hidden" }}>
              {[
                ["Account", me?.agreementSigned ? "Active" : "Waiting for signature"],
                ["Fee", `${fee}% on each flight`],
                ["Agreement", data.agreement || (me?.agreementSigned ? "Signed" : "Not signed yet")]
              ].map(([k, v], i) => (
                <View key={k} style={{ minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, borderTopWidth: i ? 1 : 0, borderTopColor: p.border }}>
                  <Text style={{ fontFamily: F.body500, fontSize: 14, color: p.text }}>{k}</Text>
                  <Text style={{ fontFamily: F.body500, fontSize: 13, color: p.textMuted }}>{v}</Text>
                </View>
              ))}
            </View>
          </Rise>
          <Pressable onPress={() => router.push("/conversation/GEN")} accessibilityRole="button" style={{ minHeight: 52, borderRadius: 16, backgroundColor: p.surface2, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontFamily: F.body700, fontSize: 14, color: p.text }}>Contact the desk</Text>
          </Pressable>
        </>
      ) : null}
    </Screen>
  );
}
