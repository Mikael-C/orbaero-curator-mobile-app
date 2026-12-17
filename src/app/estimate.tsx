import { useTheme } from "@/theme/ThemeProvider";
import React, { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { api } from "@/lib/api";
import { airportByIcao, type Airport } from "@/lib/airports";
import { todayIso } from "@/lib/format";
import { Actions, Button, Card, DateField, Field, H2, LinkText, Mu, Notice, Row, Screen, Select, T, TimeField, toast } from "@/components/ui";
import { AirportField } from "@/components/fields";
import { C } from "@/components/theme";

interface EstimateRow {
  key: string;
  label: string;
  seats: string;
  flyingTime: string;
  low: number;
  high: number;
  publicRate?: number;
  estimate?: number;
  totalFlyingTime?: string;
  legTimes?: string[];
}
type TripKind = "return" | "one_way" | "multi_leg";
interface EstimateLeg {
  from: string;
  fromAp: Airport | null;
  to: string;
  toAp: Airport | null;
  date: string;
  time: string;
}
const MAX_LEGS = 12;
const usd = (n: number) => n.toLocaleString("en-US");
const cityOf = (a?: Airport | null, code?: string) => (a ? (a.city || a.name || code || "").split(/[\/,(]/)[0].trim() : code || "");
const emptyLeg = (date = ""): EstimateLeg => ({ from: "", fromAp: null, to: "", toAp: null, date, time: "" });

/** Price estimate (web: AgentPriceEstimateView): a client price from public market data, no tokens used. */
export default function Estimate() {
  useTheme();
  const params = useLocalSearchParams<Record<string, string>>();
  const today = todayIso();
  const [legs, setLegs] = useState<EstimateLeg[]>(() => [
    { from: String(params.from || "").toUpperCase(), fromAp: null, to: String(params.to || "").toUpperCase(), toAp: null, date: String(params.date || ""), time: String(params.time || "") }
  ]);
  const [pax, setPax] = useState(String(params.pax || ""));
  const [trip, setTrip] = useState<TripKind>(params.trip === "one_way" ? "one_way" : params.trip === "multi_leg" ? "multi_leg" : "return");
  const multi = trip === "multi_leg";
  const [rows, setRows] = useState<EstimateRow[] | null>(null);
  const [placeholders, setPlaceholders] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [cat, setCat] = useState<string>(String(params.category || ""));

  const updateLeg = (i: number, patch: Partial<EstimateLeg>) => setLegs((prev) => prev.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const changeTrip = (t: TripKind) => {
    setTrip(t);
    if (t === "multi_leg") setLegs((prev) => (prev.length >= 2 ? prev : [...prev, emptyLeg()]));
    else setLegs((prev) => [prev[0] || emptyLeg()]);
  };

  const used = multi ? legs : [legs[0]];
  const missingIdx = used.findIndex((l) => !l.from || !l.to);
  const sameLegIdx = used.findIndex((l) => l.from && l.to && l.from === l.to);
  const legDateError = (i: number): string | null => {
    const l = used[i];
    if (!l || !l.date) return null;
    if (l.date < today) return "Date cannot be in the past.";
    if (i > 0) {
      const prev = used[i - 1];
      if (prev?.date && l.date < prev.date) return `Leg ${i + 1} date cannot be before Leg ${i}.`;
      if (prev?.date && l.date === prev.date && l.time && prev.time && l.time < prev.time) return `Leg ${i + 1} departure time cannot be before Leg ${i}.`;
    }
    return null;
  };
  const dateProblemIdx = used.findIndex((_, i) => Boolean(legDateError(i)));
  const ap = (l: EstimateLeg, side: "from" | "to") => (side === "from" ? l.fromAp || airportByIcao(l.from) : l.toAp || airportByIcao(l.to));
  const routeKey = used.map((l) => `${l.from}:${ap(l, "from")?.lat ?? ""},${ap(l, "from")?.lng ?? ""}->${l.to}:${ap(l, "to")?.lat ?? ""},${ap(l, "to")?.lng ?? ""}@${l.date}`).join("|");
  const first = legs[0];

  // Estimate as soon as every airport is known (no tokens are used)
  useEffect(() => {
    if (missingIdx !== -1 || sameLegIdx !== -1) {
      setRows(null);
      setError(null);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    const fromA = ap(first, "from");
    const toA = ap(first, "to");
    const t = setTimeout(() => {
      api.curator
        .estimate({
          from: first.from,
          to: first.to,
          fromLat: fromA?.lat,
          fromLng: fromA?.lng,
          toLat: toA?.lat,
          toLng: toA?.lng,
          legs: multi
            ? JSON.stringify(
                used.map((l) => ({
                  from: { code: l.from, lat: ap(l, "from")?.lat, lng: ap(l, "from")?.lng },
                  to: { code: l.to, lat: ap(l, "to")?.lat, lng: ap(l, "to")?.lng },
                  date: l.date || undefined,
                  time: l.time || undefined
                }))
              )
            : undefined,
          pax: pax || undefined,
          trip,
          date: first.date || undefined
        })
        .then((res) => {
          if (!alive) return;
          setRows(res.data.rows || []);
          setPlaceholders(Boolean(res.data.placeholders));
          setError(null);
        })
        .catch((err: any) => alive && setError(err?.message || "The estimate could not be worked out."))
        .finally(() => alive && setLoading(false));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey, missingIdx, sameLegIdx, multi, pax, trip]);

  const chosen = rows && rows.length ? rows.find((r) => r.key === cat) || rows[0] : null;
  const shareText = useMemo(() => {
    if (!chosen) return "";
    const route = multi
      ? used.map((l) => `${cityOf(ap(l, "from"), l.from)}–${cityOf(ap(l, "to"), l.to)}`).join(", ")
      : `${cityOf(ap(first, "from"), first.from)}–${cityOf(ap(first, "to"), first.to)}${trip === "return" ? " return" : ""}`;
    const price = chosen.high > chosen.low ? `between $${usd(chosen.low)} and $${usd(chosen.high)}` : `about $${usd(chosen.estimate ?? chosen.low)}`;
    return `${route}${pax ? `, ${pax} pax` : ""}, ${chosen.label.toLowerCase()} ${price} (estimate, not a quote). Shall I get you a firm offer?`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, routeKey, trip, pax]);

  const copy = async () => {
    if (!shareText) return;
    await Clipboard.setStringAsync(shareText);
    toast("Copied. Paste it into WhatsApp.");
  };

  const requestThis = (r: EstimateRow) => {
    if (dateProblemIdx !== -1) {
      setError(legDateError(dateProblemIdx));
      return;
    }
    const q: Record<string, string> = { from: first.from, to: first.to, trip, category: r.key };
    if (multi) q.legs = JSON.stringify(used.map((l) => ({ from: l.from, to: l.to, date: l.date || "", time: l.time || "" })));
    else {
      if (first.date) q.date = first.date;
      if (first.time) q.time = first.time;
    }
    if (pax) q.pax = pax;
    router.push({ pathname: "/requests/new", params: q });
  };

  const legFields = (l: EstimateLeg, i: number) => {
    const prevDate = i > 0 ? legs[i - 1]?.date : "";
    const minDate = prevDate && prevDate > today ? prevDate : today;
    const dErr = legDateError(i);
    return (
      <View>
        <AirportField label="From" value={l.from} onChange={(code, a) => updateLeg(i, { from: code, fromAp: a || null })} />
        <AirportField label="To" value={l.to} onChange={(code, a) => updateLeg(i, { to: code, toAp: a || null })} />
        <DateField label="Date" value={l.date} onChange={(v) => updateLeg(i, { date: v })} min={minDate} error={Boolean(dErr)} clearable />
        <TimeField label="Departure time (local)" value={l.time} onChange={(v) => updateLeg(i, { time: v })} />
        {dErr ? <Notice tone="bad">{dErr}</Notice> : null}
      </View>
    );
  };

  return (
    <Screen>
      <Card>
        <Select
          label="Trip"
          value={trip}
          onChange={(v) => changeTrip(v as TripKind)}
          options={[
            { label: "Round trip · back the same day", value: "return" },
            { label: "One way", value: "one_way" },
            { label: "Multi-leg", value: "multi_leg" }
          ]}
        />
        {!multi ? (
          legFields(legs[0], 0)
        ) : (
          <View>
            {legs.map((l, i) => (
              <View key={i} style={{ borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 12, marginBottom: 10, backgroundColor: C.white }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }}>
                  <T bold>Leg {i + 1}</T>
                  {legs.length > 2 ? <LinkText onPress={() => setLegs((prev) => prev.filter((_, j) => j !== i))}>Remove</LinkText> : null}
                </View>
                {legFields(l, i)}
              </View>
            ))}
            {legs.length < MAX_LEGS ? <Button title="+ Add leg" onPress={() => setLegs((prev) => [...prev, emptyLeg()])} style={{ marginBottom: 12 }} /> : null}
          </View>
        )}
        <Field label="Passengers" value={pax} onChangeText={(v) => setPax(v.replace(/[^0-9]/g, "").slice(0, 2))} keyboardType="number-pad" />
        {rows && rows.length ? (
          <Select label="Category" value={chosen?.key || ""} onChange={setCat} options={rows.map((r) => ({ label: `${r.label} · ${r.seats} seats`, value: r.key }))} />
        ) : (
          <Mu>{multi ? "Pick every airport to choose a category." : "Pick both airports to choose a category."}</Mu>
        )}
      </Card>

      <Card>
        <H2>Estimated client price</H2>
        {!chosen ? (
          <Mu>
            {sameLegIdx !== -1
              ? `Leg ${sameLegIdx + 1} starts and ends at the same airport. Pick a different one.`
              : error
                ? error
                : loading
                  ? "Working out the estimate…"
                  : rows && rows.length === 0
                    ? `No category seats ${pax} passengers. Ask the desk for a larger aircraft.`
                    : multi
                      ? "Pick every airport to see the estimate."
                      : "Pick both airports to see the estimate."}
          </Mu>
        ) : (
          <View>
            {/* Always the range; the most likely figure under it */}
            <T style={{ fontSize: 28, fontWeight: "700" }}>
              {chosen.low !== undefined && chosen.high !== undefined && chosen.high > chosen.low
                ? `$ ${usd(chosen.low)} – ${usd(chosen.high)}`
                : `$ ${usd(chosen.estimate ?? chosen.low)}`}
            </T>
            {chosen.estimate !== undefined && chosen.high > chosen.low ? <Mu>Most likely about $ {usd(chosen.estimate)}</Mu> : null}
            <Mu>
              {[
                chosen.label,
                multi ? `multi-leg · ${used.length} legs` : trip === "return" ? "round trip" : "one way",
                pax ? `${pax} pax` : "",
                multi ? (chosen.totalFlyingTime ? `${chosen.totalFlyingTime} flying in all` : "") : chosen.flyingTime ? `${chosen.flyingTime} each way` : ""
              ]
                .filter(Boolean)
                .join(" · ")}
            </Mu>
            {multi && chosen.legTimes && chosen.legTimes.length === used.length
              ? chosen.legTimes.map((t, i) => <Row key={i} first={i === 0} label={<Mu>{`${cityOf(ap(used[i], "from"), used[i].from)} → ${cityOf(ap(used[i], "to"), used[i].to)}`}</Mu>} value={<Mu>{t}</Mu>} />)
              : null}
            {chosen.estimate !== undefined && chosen.publicRate !== undefined ? <Row label={<Mu>Public market rate</Mu>} value={`$ ${usd(chosen.publicRate || 0)}`} /> : null}
            <Mu style={{ marginTop: 8 }}>
              An estimate from public market data, not a quote. Your own mark-up is added when the desk quotes. Valid for orientation only.
              {placeholders ? " Indicative range from market rates until the desk fills in its rate table." : ""}
            </Mu>
            {dateProblemIdx !== -1 ? <Notice tone="bad" style={{ marginTop: 8 }}>{legDateError(dateProblemIdx) || ""}</Notice> : null}
            <Actions style={{ marginTop: 12 }}>
              <Button title="Copy for WhatsApp" onPress={copy} />
              <Button title="Turn into a request" variant="gold" onPress={() => requestThis(chosen)} disabled={dateProblemIdx !== -1} />
            </Actions>
          </View>
        )}
      </Card>
      <Mu>Each estimate uses no tokens. Turning it into a request uses 1 token per leg, as usual.</Mu>
    </Screen>
  );
}
