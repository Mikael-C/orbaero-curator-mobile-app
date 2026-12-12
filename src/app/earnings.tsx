import { useTheme } from "@/theme/ThemeProvider";
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { api } from "@/lib/api";
import { escapeHtml, shareHtmlAsPdf } from "@/lib/files";
import { dayText, money } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { C } from "@/components/theme";
import { Button, Card, Kpi, LoadState, Mu, Pill, RefId, Row, Screen, Sheet, T, toast } from "@/components/ui";

type Data = {
  rows: { id: string; trip: string; token: string; client: string; amount: number; currency: string; lastFlight: string | null; status: string; statusLabel: string; reason: string; paidAt: string | null }[];
  totals: { earnedThisYear: number; withTheMd: number; paidOut: number; upcoming: number };
  currency: string;
};

interface Statement {
  number: string;
  trip: string;
  client: string;
  curator: string;
  tier?: string;
  currency: string;
  amount: number;
  status: string;
  statusLabel: string;
  reason: string;
  paidAt: string | null;
  lastFlight?: string | null;
  readyAt?: string | null;
  authorisedAt?: string | null;
  authorisedBy?: string;
  bankRef?: string;
  versions: { version: string; label: string; at: string | null; reason: string; clientPrice: number; deskPrice: number; markup: number; change: number | null; currency: string; breakdown: { item: string; desk: number; markup: number | null }[] }[];
}

/** Earnings (web: AgentEarningsView): your mark-up per trip and where each payout stands. */
export default function Earnings() {
  useTheme();
  const { data, error, loading, reload, refreshing, onRefresh } = useLoad<Data>(() => api.curator.earnings(), []);
  const [statementFor, setStatementFor] = useState<string | null>(null);
  if (!data)
    return (
      <Screen>
        <LoadState loading={loading} error={error} onRetry={() => reload()} />
      </Screen>
    );
  const cur = data.currency;
  const pill = (r: Data["rows"][number]) =>
    r.status === "paid" || r.status === "authorised" ? (
      <Pill tone="ok">{r.status === "paid" ? `Paid${r.paidAt ? ` ${dayText(r.paidAt)}` : ""}` : "Authorised by MD"}</Pill>
    ) : r.status === "ready" ? (
      <Pill tone="warn">With the MD</Pill>
    ) : r.status === "blocked" ? (
      <Pill tone="bad">{r.statusLabel}</Pill>
    ) : (
      <Pill tone="gr">{r.statusLabel || "Not due"}</Pill>
    );
  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
        <Kpi label="Earned this year" value={money(data.totals.earnedThisYear, cur, 2)} />
        <Kpi label="Waiting for MD authorisation" value={money(data.totals.withTheMd, cur, 2)} />
        <Kpi label="Paid out" value={money(data.totals.paidOut, cur, 2)} />
      </View>
      {data.rows.length === 0 ? (
        <Card>
          <Mu>No payouts yet.</Mu>
        </Card>
      ) : (
        data.rows.map((r) => (
          <Card key={r.id} onPress={() => router.push(`/trips/${encodeURIComponent(r.token)}`)} accessibilityLabel={`Payout for ${r.trip}`}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <RefId value={r.trip} />
              <T bold style={{ color: C.green }}>{money(r.amount, r.currency, 2)}</T>
            </View>
            {r.client ? <Mu>{r.client}</Mu> : null}
            <Mu>
              {r.id} · {r.reason || `Last flight ${dayText(r.lastFlight)}`}
            </Mu>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
              {pill(r)}
              <Button title="Statement" small onPress={() => setStatementFor(r.token)} />
            </View>
          </Card>
        ))
      )}
      <Mu>Paid by bank transfer after the MD authorises, under your signed Curator agreement. A payout is ready 7 days after the last flight once your client has paid in full.</Mu>
      <StatementSheet token={statementFor} onClose={() => setStatementFor(null)} />
    </Screen>
  );
}

function StatementSheet({ token, onClose }: { token: string | null; onClose: () => void }) {
  const [s, setS] = useState<Statement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!token) return;
    setS(null);
    setError(null);
    api.curator
      .payoutStatement(token)
      .then((r) => setS(r.data))
      .catch((e: any) => setError(e?.message || "The statement could not be loaded."));
  }, [token]);
  const last = s?.versions[s.versions.length - 1];
  const number = s ? (last ? `PO-${s.trip.replace(/^TRI-/, "")}${last.label}` : s.number) : "";
  const cur = s?.currency || "EUR";
  const rows = last?.breakdown?.length ? last.breakdown : last ? [{ item: "Trip", desk: last.deskPrice, markup: last.markup }] : [];
  const pct = (m: number, d: number) => (d ? ` (${Math.round((m / d) * 1000) / 10} %)` : "");

  const download = async () => {
    if (!s) return;
    setBusy(true);
    try {
      const e = escapeHtml;
      const stampText = s.status === "paid" ? "PAID" : s.status === "authorised" ? "AUTHORISED BY THE MD" : s.status === "blocked" ? "ON HOLD" : "";
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{font-family:Helvetica,Arial,sans-serif;color:#1E2D44;margin:36px;font-size:12px}
h1{font-size:22px;margin:0}.id{color:#7a838d;margin:4px 0 18px}.stamp{display:inline-block;border:2px solid #137F4E;color:#137F4E;padding:3px 8px;font-weight:700;margin-left:8px;font-size:11px}
table{width:100%;border-collapse:collapse;margin:8px 0}td,th{padding:6px 4px;border-bottom:1px solid #e3e6ea;text-align:left}.n{text-align:right}.tot td{font-weight:700;border-top:2px solid #1E2D44}
.meta td:first-child{color:#7a838d;width:120px}h2{font-size:13px;margin:18px 0 4px}.box{border:1px solid #e3e6ea;padding:10px;margin-top:12px;border-radius:6px}.mu{color:#7a838d}
</style></head><body>
<h1>Curator payout statement${stampText ? `<span class="stamp">${stampText}</span>` : ""}</h1><div class="id">${e(number)}</div>
<table class="meta">
<tr><td>Curator</td><td>${e(s.curator)}</td></tr>
<tr><td>Basis</td><td>Curator agreement · mark-up on the signed version</td></tr>
<tr><td>Trip</td><td>${e(s.trip)}${last ? e(last.label) : ""}${s.client ? ` · ${e(s.client)}` : ""}</td></tr>
<tr><td>Last flight</td><td>${s.lastFlight ? e(dayText(s.lastFlight)) : "—"}</td></tr>
<tr><td>Ready</td><td>${s.readyAt ? `${e(dayText(s.readyAt))} · 7 days after the last flight, client paid in full` : e(s.reason || "—")}</td></tr>
<tr><td>Authorised</td><td>${s.authorisedAt ? `${e(s.authorisedBy || "MD")} · ${e(dayText(s.authorisedAt))}` : e(s.statusLabel || "Not yet")}</td></tr>
</table>
<h2>Your mark-up</h2><table><tr><th>Item</th><th class="n">Desk price</th><th class="n">Your mark-up</th></tr>
${rows
  .map(
    (r) =>
      `<tr><td>${e(r.item)}</td><td class="n">${e(money(r.desk, cur, 2))}</td><td class="n">${
        r.markup === null ? '<span class="mu">No mark-up · priced by the desk</span>' : `${e(money(r.markup, cur, 2))}<span class="mu">${pct(r.markup, r.desk)}</span>`
      }</td></tr>`
  )
  .join("")}
<tr class="tot"><td>Payout</td><td></td><td class="n">${e(money(s.amount, cur, 2))}</td></tr></table>
<div class="mu">Desk price = client price of the item before your mark-up. Taxes are outside the mark-up.</div>
<h2>How it changed</h2><table>
${s.versions
  .map(
    (v) =>
      `<tr><td>${e(s.trip)}${e(v.label)} · ${v.change === null ? "booked" : e(v.reason || "revised")}</td><td class="n">${
        v.change === null ? e(money(v.markup, cur, 2)) : `${v.change >= 0 ? "+ " : "− "}${e(money(Math.abs(v.change), cur, 2))}`
      }</td></tr>`
  )
  .join("")}
<tr class="tot"><td>Payout</td><td class="n">${e(money(s.amount, cur, 2))}</td></tr></table>
<div class="box">${
        s.status === "paid"
          ? `Paid by bank transfer on ${s.paidAt ? e(dayText(s.paidAt)) : "—"} to the account in your Curator profile${s.bankRef ? ` · bank reference ${e(s.bankRef)}` : ""} · reference <b>${e(number)}</b>.`
          : `Paid by bank transfer to the account in your Curator profile · reference <b>${e(number)}</b>${s.reason ? ` · ${e(s.reason)}` : ""}.`
      }</div>
</body></html>`;
      await shareHtmlAsPdf(html, `${number}.pdf`);
    } catch (err: any) {
      toast(err?.message || "The PDF could not be made.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={Boolean(token)}
      title="Payout statement"
      onClose={onClose}
      footer={s ? <Button title={busy ? "Making the PDF…" : "Download PDF"} variant="primary" onPress={download} disabled={busy} full /> : undefined}
    >
      {!s ? (
        <LoadState loading={!error} error={error} />
      ) : (
        <View>
          <T bold>{number}</T>
          {s.status === "paid" ? <Pill tone="ok">PAID</Pill> : s.status === "authorised" ? <Pill tone="inf">AUTHORISED BY THE MD</Pill> : s.status === "blocked" ? <Pill tone="bad">ON HOLD</Pill> : null}
          <Row first label={<Mu>Curator</Mu>} value={s.curator} />
          <Row label={<Mu>Trip</Mu>} value={`${s.trip}${last ? last.label : ""}${s.client ? ` · ${s.client}` : ""}`} />
          <Row label={<Mu>Last flight</Mu>} value={s.lastFlight ? dayText(s.lastFlight) : "—"} />
          <Row label={<Mu>Ready</Mu>} value={s.readyAt ? `${dayText(s.readyAt)} · 7 days after the last flight` : s.reason || "—"} />
          <Row label={<Mu>Authorised</Mu>} value={s.authorisedAt ? `${s.authorisedBy || "MD"} · ${dayText(s.authorisedAt)}` : s.statusLabel || "Not yet"} />
          <T bold style={{ marginTop: 12 }}>
            Your mark-up
          </T>
          {rows.map((r, i) => (
            <Row
              key={r.item}
              first={i === 0}
              label={
                <View>
                  <T>{r.item}</T>
                  <Mu>Desk price {money(r.desk, cur, 2)}</Mu>
                </View>
              }
              value={r.markup === null ? <Mu>No mark-up · priced by the desk</Mu> : `${money(r.markup, cur, 2)}${pct(r.markup, r.desk)}`}
            />
          ))}
          <Row label={<T bold>Payout</T>} value={<T bold>{money(s.amount, cur, 2)}</T>} />
          <T bold style={{ marginTop: 12 }}>
            How it changed
          </T>
          {s.versions.map((v, i) => (
            <Row
              key={v.label}
              first={i === 0}
              label={`${s.trip}${v.label} · ${v.change === null ? "booked" : v.reason || "revised"}`}
              value={v.change === null ? money(v.markup, cur, 2) : `${v.change >= 0 ? "+ " : "− "}${money(Math.abs(v.change), cur, 2)}`}
            />
          ))}
          <Mu style={{ marginTop: 10 }}>
            {s.status === "paid"
              ? `Paid by bank transfer on ${s.paidAt ? dayText(s.paidAt) : "—"}${s.bankRef ? ` · bank reference ${s.bankRef}` : ""} · reference ${number}.`
              : `Paid by bank transfer to the account in your Curator profile · reference ${number}${s.reason ? ` · ${s.reason}` : ""}.`}
          </Mu>
        </View>
      )}
    </Sheet>
  );
}
