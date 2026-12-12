import { useTheme } from "@/theme/ThemeProvider";
import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { api } from "@/lib/api";
import { getWebUrl } from "@/lib/config";
import { emit } from "@/lib/events";
import { stamp } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { Actions, Button, Card, Kpi, LoadState, Mu, Notice, RefId, Row, Screen, Sub, T, toast } from "@/components/ui";
import { C } from "@/components/theme";

interface Option {
  tokens: number;
  price: number;
  currency: string;
  symbol: string;
  savePct: number;
}
interface TokenData {
  balance: number;
  buckets: { monthly: number; free: number; paid: number };
  tier: string;
  monthlyAllowance: number;
  monthlyLeft: number;
  monthlyExpires: string;
  earnedThisYear: number;
  returned: number;
  returnedReasons: string[];
  ledger: { id: string; at: string; movement: string; tripRef: string; tokens: number; type: string }[];
  single: Option;
  bundles: Option[];
  cardPayments: boolean;
}
const PAGE = 10;

/** Tokens (web: AgentTokensView): balance, allowance, movements and buying tokens. */
export default function Tokens() {
  useTheme();
  const { data, error, loading, reload, refreshing, onRefresh } = useLoad<TokenData>(() => api.curator.tokens(), []);
  const [selected, setSelected] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [buying, setBuying] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  useEffect(() => {
    if (data && selected === null) setSelected(data.bundles[0]?.tokens ?? data.single.tokens);
  }, [data, selected]);

  if (!data)
    return (
      <Screen>
        <Sub>1 token per leg of a quote request. Once the contract is signed, no more tokens for that trip.</Sub>
        <LoadState loading={loading} error={error} onRetry={() => reload()} />
      </Screen>
    );

  const options = [data.single, ...data.bundles];
  const chosen = options.find((o) => o.tokens === selected) || data.bundles[0] || data.single;
  const pages = Math.max(1, Math.ceil(data.ledger.length / PAGE));
  const current = Math.min(page, pages);
  const pageRows = data.ledger.slice((current - 1) * PAGE, current * PAGE);

  const checkPurchase = async (id: string) => {
    try {
      const res = await api.curator.checkPurchase(id);
      if (res?.data?.status === "paid") {
        setNotice({ tone: "ok", text: `${res.data.added || ""} tokens added.`.trim() });
        emit("tokens-changed");
        reload("silent");
      } else setNotice({ tone: "bad", text: "The payment is not confirmed yet. Pull down to refresh in a moment." });
    } catch (err: any) {
      setNotice({ tone: "bad", text: err?.message || "The payment could not be checked." });
    }
  };

  const buy = async () => {
    if (!chosen) return;
    if (data.cardPayments && !getWebUrl()) {
      setNotice({ tone: "bad", text: "Set the web portal address in Server settings first: the card payment page returns there." });
      return;
    }
    setBuying(true);
    setNotice(null);
    try {
      const res = await api.curator.buyTokens(chosen.tokens);
      if (res?.data?.checkoutUrl) {
        await WebBrowser.openBrowserAsync(res.data.checkoutUrl);
        if (res.data.purchaseId) await checkPurchase(res.data.purchaseId);
        return;
      }
      setNotice({ tone: "ok", text: `${chosen.tokens} token${chosen.tokens === 1 ? "" : "s"} added. The desk sends the invoice.` });
      toast(`${chosen.tokens} token${chosen.tokens === 1 ? "" : "s"} added to your balance.`);
      emit("tokens-changed");
      reload("silent");
    } catch (err: any) {
      setNotice({ tone: "bad", text: err?.message || "The purchase could not be completed." });
    } finally {
      setBuying(false);
    }
  };

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Sub>1 token per leg of a quote request. Once the contract is signed, no more tokens for that trip.</Sub>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
        <Kpi label="Balance" value={data.balance} gold sub={`Monthly ${data.buckets.monthly} · free ${data.buckets.free} · paid ${data.buckets.paid}`} />
        <Kpi label="Monthly allowance" value={data.monthlyAllowance} sub={`${data.monthlyLeft} left · expire ${data.monthlyExpires}`} />
        <Kpi label="Earned this year" value={data.earnedThisYear} sub="+1 per completed booking" />
        <Kpi label="Returned" value={data.returned} sub={data.returnedReasons.length ? data.returnedReasons.join(" · ") : "no aircraft · operational cancellation"} />
      </View>

      <Card title="Buy tokens">
        {options.map((o) => (
          <Pressable
            key={o.tokens}
            onPress={() => setSelected(o.tokens)}
            style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 10, paddingHorizontal: 8, borderRadius: 8, backgroundColor: selected === o.tokens ? C.goldTint : "transparent" }}
          >
            <T bold={selected === o.tokens}>
              {o.tokens} token{o.tokens === 1 ? "" : "s"}
              {o.savePct ? ` · save ${o.savePct}%` : ""}
            </T>
            <T bold>
              {o.symbol}
              {o.price.toLocaleString("en-US")}
            </T>
          </Pressable>
        ))}
        <Button title={buying ? "Working…" : `Buy ${chosen.tokens} token${chosen.tokens === 1 ? "" : "s"}`} variant="gold" onPress={buy} disabled={buying || !chosen} full style={{ marginTop: 10 }} />
        {notice ? (
          <Notice tone={notice.tone} style={{ marginTop: 10 }}>
            {notice.text}
          </Notice>
        ) : null}
        <Mu style={{ marginTop: 10 }}>Used in this order: monthly, then free, then paid. Paid tokens never expire. Two revisions per request are free before signing; a third change is a new request.</Mu>
      </Card>

      <Card title="Movements">
        {data.ledger.length === 0 ? <Mu>No token movements yet.</Mu> : null}
        {pageRows.map((l, i) => (
          <Row
            key={l.id}
            first={i === 0}
            align="flex-start"
            label={
              <View>
                <T>{l.movement}</T>
                <Mu>
                  {stamp(l.at)} · {l.type}
                </Mu>
                {l.tripRef ? <RefId value={l.tripRef} size={13} /> : null}
              </View>
            }
            value={<T bold>{l.tokens > 0 ? `+${l.tokens}` : l.tokens < 0 ? `−${Math.abs(l.tokens)}` : "0"}</T>}
          />
        ))}
        {data.ledger.length > PAGE ? (
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10 }}>
            <Mu>
              {(current - 1) * PAGE + 1}–{Math.min(current * PAGE, data.ledger.length)} of {data.ledger.length}
            </Mu>
            <Actions>
              <Button title="‹ Prev" small disabled={current === 1} onPress={() => setPage(current - 1)} />
              <Button title="Next ›" small disabled={current === pages} onPress={() => setPage(current + 1)} />
            </Actions>
          </View>
        ) : null}
      </Card>
    </Screen>
  );
}
