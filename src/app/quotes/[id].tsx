import { useTheme } from "@/theme/ThemeProvider";
import React, { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams, type Href } from "expo-router";
import { api } from "@/lib/api";
import { emit } from "@/lib/events";
import { DECLINE_REASONS, money, refText } from "@/lib/format";
import { optionPhoto, optionSpecs, optionTitle, totalFlying, type OptionLeg, type QuoteData, type QuoteOption } from "@/lib/quoteTypes";
import { useLoad } from "@/lib/useLoad";
import { Actions, Button, Card, Field, H1, LinkText, LoadState, Mu, Notice, Pill, RefId, Row, Screen, Select, Sub, T, confirm, toast } from "@/components/ui";
import { AgreementCard, BreakdownTable, MessageDeskLink, openDocumentPage } from "@/components/curator";
import { AircraftPhoto } from "@/components/AircraftPhoto";
import { C } from "@/components/theme";
import { F } from "@/theme/typography";

const appHref = (h?: string | null) => {
  const m = String(h || "").match(/^\/agent\/(quotes|trips|requests)\/([^/?#]+)/);
  return m ? `/${m[1]}/${m[2]}` : "";
};

/** One quote (web: AgentQuoteDetailView): options, flight, price, versions, agreement and the Curator's actions. */
export default function QuoteDetail() {
  useTheme();
  const { id: raw } = useLocalSearchParams<{ id: string }>();
  const id = decodeURIComponent(String(raw || ""));
  const { data: q, error, loading, reload, refreshing, onRefresh } = useLoad<QuoteData>(() => api.curator.quote(id), [id]);
  const [asking, setAsking] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [declineReason, setDeclineReason] = useState("");
  const [declineNote, setDeclineNote] = useState("");
  const [changeText, setChangeText] = useState("");
  const [working, setWorking] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string; newRequest?: boolean } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  // Opening the quote reads the desk's messages about it, so the Requests count drops
  const readKey = useRef("");
  const threadKey = q ? String(q.id || q.mongoId || "") : "";
  useEffect(() => {
    if (!threadKey || readKey.current === threadKey) return;
    readKey.current = threadKey;
    api.curator
      .thread(threadKey)
      .then(() => emit("messages-changed"))
      .catch(() => undefined);
  }, [threadKey]);

  if (!q)
    return (
      <Screen>
        <LoadState loading={loading} error={error} onRetry={() => reload()} />
      </Screen>
    );

  const cur = q.price.currency;
  const sub = [q.client, q.owner, q.departure, q.pax ? `${q.pax} pax` : "", q.expires].filter(Boolean).join(" · ");
  const locked = q.state.booked || Boolean(q.state.confirmedAt) || q.isExpired || !q.state.isLatest || Boolean(q.state.declined);
  const optList = q.options || [];
  const isOptions = q.kind === "options" && optList.length > 1;
  const shown =
    optList.find((o) => o.letter === picked) ||
    optList.find((o) => o.letter === q.chosenOption) ||
    optList.find((o) => o.recommended && !o.closed) ||
    optList.find((o) => !o.closed) ||
    optList[0] ||
    null;

  const askChange = async () => {
    if (!changeText.trim()) return;
    setWorking("change");
    try {
      const res = await api.curator.askChange(q.id, changeText.trim());
      setAsking(false);
      setChangeText("");
      const left = res?.data?.freeChangesLeft ?? 0;
      toast(`Change request sent to the desk for ${refText(q.ref)}.`);
      setMessage({ tone: "ok", text: `Sent to the desk. The revised quote shows here when it is ready. ${left} free change${left === 1 ? "" : "s"} left on this request.` });
      reload("silent");
    } catch (err: any) {
      if (err?.code === "NEW_REQUEST_NEEDED") {
        setAsking(false);
        setMessage({ tone: "err", text: err.message, newRequest: true });
      } else setMessage({ tone: "err", text: err?.message || "The change could not be sent." });
      toast(err?.message || "The change could not be sent.", "error");
    } finally {
      setWorking(null);
    }
  };

  const confirmQuote = async () => {
    if (!(await confirm("The client agrees to this quote? The desk rechecks the aircraft before the contract goes out.", { title: "Client agrees", ok: "Yes, confirm" }))) return;
    setWorking("confirm");
    try {
      await api.curator.confirmQuote(q.id);
      setMessage({ tone: "ok", text: "Confirmed. The desk is rechecking the aircraft; the charter agreement follows. The trip is booked once the signed agreement is back and the desk confirms it." });
      toast(`Client confirmation for ${refText(q.ref)} sent to the desk.`);
      reload("silent");
    } catch (err: any) {
      setMessage({ tone: "err", text: err?.message || "The confirmation could not be sent." });
      toast(err?.message || "The confirmation could not be sent.", "error");
    } finally {
      setWorking(null);
    }
  };

  const choose = async (letter: string) => {
    if (!(await confirm(`Choose option ${letter} for your client? The desk rechecks that aircraft before the agreement goes out; the other options close.`, { title: `Choose option ${letter}`, ok: `Choose option ${letter}` }))) return;
    setWorking(`choose-${letter}`);
    try {
      const res = await api.curator.confirmQuote(q.id, letter);
      toast(`Option ${letter} sent to the desk.`);
      if (res?.data?.id) router.replace(`/quotes/${encodeURIComponent(res.data.id)}`);
      else reload("silent");
    } catch (err: any) {
      setMessage({ tone: "err", text: err?.message || "The choice could not be sent." });
      toast(err?.message || "The choice could not be sent.", "error");
    } finally {
      setWorking(null);
    }
  };

  const decline = async () => {
    setWorking("decline");
    setMessage(null);
    try {
      await api.curator.declineQuote(q.id, { reason: declineReason, note: declineNote.trim() || undefined });
      setDeclining(false);
      setMessage({ tone: "ok", text: `Recorded: the client declined ${refText(q.ref)}. The desk was told.` });
      reload("silent");
    } catch (e: any) {
      setMessage({ tone: "err", text: e?.message || "It could not be saved." });
    } finally {
      setWorking(null);
    }
  };

  const statusLine = q.state.declined
    ? `Declined · ${q.state.declined.reason}`
    : q.state.booked
      ? "Booked"
      : q.state.agreementSent
        ? "Aircraft confirmed · send your client the signing link"
        : q.state.recheck === "not_available"
          ? "Not available · the desk is preparing a replacement"
          : q.state.confirmedAt
            ? `${q.chosenOption ? `Option ${q.chosenOption} chosen · ` : ""}Desk is rechecking availability`
            : q.isExpired
              ? "Expired · ask the desk to renew"
              : isOptions
                ? "Choose an option"
                : "Sent · waiting for your client";


  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Stack.Screen options={{ title: refText(q.ref) || "Quote" }} />
      <H1>
        <RefId value={q.ref} size={22} />
      </H1>
      <T bold>{q.title}</T>
      <Sub>{sub}</Sub>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 12 }}>
        <Pill tone={q.state.booked || q.state.agreementSent ? "ok" : "inf"}>{statusLine}</Pill>
        <MessageDeskLink threadKey={q.id || q.mongoId} />
      </View>
      {q.state.agreementSent && !q.state.booked ? (
        <Notice tone="inf">Send your client the signing link (Charter agreement, below), or upload the copy they signed. The desk then confirms the signed agreement and books the trip.</Notice>
      ) : null}
      {q.state.booked && q.state.tripHref ? <Button title="Open trip" variant="primary" onPress={() => router.push((appHref(q.state.tripHref) || "/trips") as Href)} style={{ marginBottom: 12 }} /> : null}
      {!q.state.isLatest ? (
        <Notice tone="warn">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <T style={{ flex: 1 }}>A newer version of this quote exists.</T>
            <LinkText onPress={() => router.replace((appHref(q.state.latestHref) || "/requests") as Href)}>Open the latest</LinkText>
          </View>
        </Notice>
      ) : null}

      {isOptions ? (
        <Card title={`${optList.length} options`}>
          <Mu style={{ marginBottom: 10 }}>Tap an option to see its flights. Each option is priced for the whole trip.</Mu>
          {optList.map((o) => (
            <OptionCard
              key={o.letter}
              o={o}
              on={shown?.letter === o.letter}
              chosen={q.chosenOption === o.letter}
              onPress={() => setPicked(o.letter)}
              action={
                o.closed ? null : q.isExpired ? (
                  <Button title="Ask the desk to renew" onPress={() => router.push(`/conversation/${encodeURIComponent(q.id || q.mongoId)}`)} full />
                ) : q.chosenOption === o.letter ? null : (
                  <Button title={working === `choose-${o.letter}` ? "Sending…" : `Choose option ${o.letter}`} variant="gold" disabled={locked || working !== null} onPress={() => choose(o.letter)} full />
                )
              }
            />
          ))}
        </Card>
      ) : null}

      <Card title={isOptions ? "Trip details · all options" : "Flight"}>
        <Row first label={<Mu>Route</Mu>} value={q.flight.route || "—"} />
        {!isOptions ? <Row label={<Mu>Aircraft</Mu>} value={q.flight.aircraft || "—"} /> : null}
        {q.pax ? <Row label={<Mu>Passengers</Mu>} value={String(q.pax)} /> : null}
        <Row label={<Mu>Luggage</Mu>} value={q.flight.luggage || "—"} />
        {!isOptions && !(q.legs && q.legs.length > 1) ? <Row label={<Mu>Departs</Mu>} value={q.flight.departs || "—"} /> : null}
        {!isOptions && !(q.legs && q.legs.length > 1) ? <Row label={<Mu>Arrives</Mu>} value={q.flight.arrives || "—"} /> : null}
        <Row label={<Mu>Services</Mu>} value={q.flight.services || "—"} />
        {q.legs && q.legs.length > 1 && !isOptions
          ? q.legs.map((l) => (
              <Row
                key={l.n}
                align="flex-start"
                label={
                  <View>
                    <T bold>
                      Leg {l.n} · {l.route}
                    </T>
                    <Mu>
                      {[
                        l.date,
                        l.departs && l.arrives ? `${l.departs} → ${l.arrives} LT` : l.departs ? `${l.departs} LT` : "",
                        l.flightTime ? `${l.flightTime} flying` : "",
                        new Set((q.legs || []).map((x) => x.aircraft).filter(Boolean)).size > 1 ? l.aircraft : "",
                        `${l.pax} pax`
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Mu>
                    {l.requestedPax && l.requestedPax !== l.pax ? <Pill tone="warn">changed by the desk · requested {l.requestedPax}</Pill> : null}
                  </View>
                }
              />
            ))
          : null}
      </Card>

      {!isOptions ? (
        <Card title="Price">
          {q.breakdown && q.breakdown.length > 0 ? (
            <View>
              <BreakdownTable rows={q.breakdown} currency={cur} total={q.price.margin} />
              <Row label={<T bold>Client price</T>} value={<T bold style={{ color: C.gold }}>{money(q.price.client, cur, 2)}</T>} />
            </View>
          ) : (
            <View>
              <Row first label="Net price to you" value={money(q.price.net, cur, 2)} />
              <Row label={`Your margin ${q.price.marginPct} %`} value={money(q.price.margin, cur, 2)} />
              <Row label={<T bold>Client price</T>} value={<T bold style={{ color: C.gold }}>{money(q.price.client, cur, 2)}</T>} />
            </View>
          )}
          <Mu style={{ marginTop: 8 }}>Operator name and company margin are never shown. The client PDF shows only the client price.</Mu>
        </Card>
      ) : null}

      {q.agreement ? (
        <AgreementCard
          quoteId={q.id}
          agreement={q.agreement}
          onOpenPdf={() => openDocumentPage(q.agreement?.bookingId || q.id, "charter_agreement", `Charter agreement ${q.agreement?.ref || ""}`.trim())}
          onChanged={() => reload("silent")}
        />
      ) : null}

      <Card>
        <Button
          title="Client PDF · share or save"
          icon="doc"
          onPress={() => {
            // The same document as the web portal: the charter agreement once the desk has sent it, else the quotation
            const agreementOut = q.state.isLatest && (q.agreement || q.state.agreementSent);
            if (agreementOut) openDocumentPage(q.agreement?.bookingId || q.id, "charter_agreement", `Charter agreement ${q.agreement?.ref || ""}`.trim(), { share: true });
            else openDocumentPage(q.id, "quotation", `Quotation ${refText(q.ref) || ""}`.trim(), { share: true });
          }}
          full
          style={{ marginBottom: 4 }}
        />
        <Mu style={{ marginBottom: 10 }}>Shows your client the {isOptions ? "options and their prices" : "aircraft, flights and price"}. Your mark-up is never on it.</Mu>
        <Button title="Ask for a change" disabled={locked || asking} onPress={() => setAsking(true)} full style={{ marginBottom: 8 }} />
        {q.state.booked ? (
          <Button title="Booked · open trip" variant="gold" onPress={() => router.push((appHref(q.state.tripHref) || "/trips") as Href)} full style={{ marginBottom: 8 }} />
        ) : isOptions ? null : (
          <Button
            title={q.state.confirmedAt ? "Client confirmed ✓" : working === "confirm" ? "Sending…" : "Client agrees · confirm"}
            variant="gold"
            disabled={locked || working !== null}
            onPress={confirmQuote}
            full
            style={{ marginBottom: 8 }}
          />
        )}
        {!q.state.booked && !q.state.declined && q.state.isLatest && !q.state.confirmedAt ? (
          <Button title="Client declined" disabled={working !== null} onPress={() => setDeclining((v) => !v)} full />
        ) : null}

        {declining && !q.state.declined ? (
          <View style={{ borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 12, marginTop: 10 }}>
            <T bold style={{ marginBottom: 8 }}>
              The client declined {refText(q.ref)}
            </T>
            <Select value={declineReason} onChange={setDeclineReason} placeholder="Choose the reason" options={DECLINE_REASONS.map((r) => ({ label: r, value: r }))} />
            <Field value={declineNote} onChangeText={setDeclineNote} multiline rows={3} placeholder="Note (optional), e.g. went with a cheaper turboprop" />
            <Actions style={{ justifyContent: "flex-end" }}>
              <Button title="Back" onPress={() => setDeclining(false)} />
              <Button title={working === "decline" ? "Saving…" : "Record decline"} variant="primary" disabled={working !== null || !declineReason} onPress={decline} />
            </Actions>
          </View>
        ) : null}
        {q.state.declined ? (
          <Mu style={{ marginTop: 10 }}>
            Declined · {q.state.declined.reason}
            {q.state.declined.note ? ` · ${q.state.declined.note}` : ""}. Ask the desk for a new quote if your client changes their mind.
          </Mu>
        ) : null}

        {asking ? (
          <View style={{ borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 12, marginTop: 10 }}>
            <T bold>Ask for a change · {refText(q.ref)}</T>
            <Mu style={{ marginVertical: 6 }}>
              {q.state.freeChangesLeft > 0
                ? `${q.state.freeChangesLeft} of 2 free changes left before signing. A third change is a new request.`
                : "Both free changes are used. A further change is a new request."}
            </Mu>
            <Field value={changeText} onChangeText={setChangeText} multiline rows={4} autoFocus placeholder="e.g. Depart at 14:15 instead of 12:00" />
            <Actions style={{ justifyContent: "flex-end" }}>
              <Button title="Cancel" onPress={() => setAsking(false)} />
              <Button title={working === "change" ? "Sending…" : "Send to the desk"} variant="primary" onPress={askChange} disabled={working !== null || !changeText.trim()} />
            </Actions>
          </View>
        ) : null}

        {message ? (
          <Notice tone={message.tone === "ok" ? "ok" : "bad"} style={{ marginTop: 10 }}>
            <T>{message.text}</T>
            {message.newRequest ? <LinkText onPress={() => router.push("/requests/new")} style={{ marginTop: 8, alignSelf: "flex-start" }}>New request</LinkText> : null}
          </Notice>
        ) : null}
        <Mu style={{ marginTop: 10 }}>
          Confirming sends it to the desk, who recheck the aircraft is still available before the contract goes out. Nothing is final until the client signs the contract and the desk confirms it.
        </Mu>
      </Card>

      <Card title="Versions">
        {q.versions.map((v, i) => (
          <Row key={v.id} first={i === 0} align="flex-start" label={<T>{`${v.label} ${v.text}`}</T>} value={<Mu>{v.when}</Mu>} />
        ))}
      </Card>
    </Screen>
  );
}

/** One option: photo, aircraft, price and mark-up; when open, its flights leg by leg inside the card. */
function OptionCard({ o, on, chosen, onPress, action }: { o: QuoteOption; on: boolean; chosen: boolean; onPress: () => void; action: React.ReactNode }) {
  const plan = o.legPlan || [];
  const total = totalFlying(plan);
  const names = new Set(plan.map((l) => l.aircraft).filter(Boolean));
  const perLegAircraft = names.size > 1;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ expanded: on, selected: chosen }}
      accessibilityLabel={`Option ${o.letter}, ${optionTitle(o)}, client price ${money(o.clientTotal, o.currency, 2)}${o.closed ? ", not chosen" : ""}`}
      style={{ borderWidth: on || chosen ? 2 : 1, borderColor: on || chosen ? C.gold : C.line, borderRadius: 18, padding: 12, marginBottom: 12, opacity: o.closed ? 0.55 : 1, backgroundColor: C.card }}
    >
      <AircraftPhoto uri={optionPhoto(o)} name={o.aircraft || optionTitle(o)} height={on ? 180 : 140} />
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10, gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 }}>
          <T bold>Option {o.letter}</T>
          {o.recommended ? <Pill tone="gold">Recommended</Pill> : null}
          {chosen ? <Pill tone="ok">Chosen</Pill> : null}
        </View>
        {o.closed && !chosen ? <Mu>Not chosen</Mu> : null}
      </View>
      <T style={{ marginTop: 4 }}>{optionTitle(o)}</T>
      <Mu>{optionSpecs(o)}</Mu>

      {on ? (
        <View style={{ marginTop: 12, borderRadius: 14, backgroundColor: C.greyTint, padding: 12, gap: 10 }}>
          <Text style={{ fontFamily: F.body700, fontSize: 11, letterSpacing: 1.1, textTransform: "uppercase", color: C.mute }}>Flights with this option</Text>
          {plan.length === 0 ? <Mu>The flights of this option are not available yet.</Mu> : null}
          {plan.map((l, i) => (
            <LegLine key={l.n} l={l} first={i === 0} showAircraft={perLegAircraft} />
          ))}
          {total ? (
            <View style={{ flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8 }}>
              <Mu>Flying time, all legs</Mu>
              <T bold>{`${plan.some((l) => l.estimated) ? "≈ " : ""}${total}`}</T>
            </View>
          ) : null}
          {plan.some((l) => l.estimated) ? <Mu style={{ fontSize: 11 }}>≈ Estimated for this aircraft; the desk confirms exact times with the agreement.</Mu> : null}
        </View>
      ) : (
        <Mu style={{ color: C.gold, marginTop: 4 }}>{plan.length ? `See the ${plan.length === 1 ? "flight" : `${plan.length} flights`} with this option` : "Tap to see the details"}</Mu>
      )}

      <View style={{ marginTop: 10 }}>
        <Row first label={<Mu>Client price</Mu>} value={<T bold style={{ color: C.gold, fontSize: 17 }}>{money(o.clientTotal, o.currency, 2)}</T>} />
        <Row label={<Mu>Your mark-up</Mu>} value={money(o.curatorMarkup, o.currency, 2)} />
      </View>
      {action ? <View style={{ marginTop: 6 }}>{action}</View> : null}
    </Pressable>
  );
}

/** A leg of an option: route, date and local times, flying time, passengers (and its own aircraft when they differ). */
function LegLine({ l, first, showAircraft }: { l: OptionLeg; first: boolean; showAircraft: boolean }) {
  const short = l.seats && l.pax > l.seats;
  return (
    <View style={{ flexDirection: "row", gap: 10, paddingTop: first ? 0 : 10, borderTopWidth: first ? 0 : 1, borderTopColor: C.line }}>
      {showAircraft ? <AircraftPhoto uri={l.image} name={l.aircraft} height={48} radius={8} compact style={{ width: 68 }} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <T bold>
          Leg {l.n} · {l.route}
        </T>
        <Mu>
          {[l.date, l.departs && l.arrives ? `${l.departs} → ${l.arrives}${l.dayOffset ? ` (+${l.dayOffset})` : ""} LT` : l.departs ? `departs ${l.departs} LT` : ""].filter(Boolean).join(" · ")}
        </Mu>
        <Mu>{[l.flightTime ? `${l.estimated ? "≈ " : ""}${l.flightTime} flying` : "", `${l.pax} pax`].filter(Boolean).join(" · ")}</Mu>
        {showAircraft ? (
          <Mu>
            {[l.aircraft || "Aircraft to be confirmed", l.category, l.year ? `built ${l.year}` : "", l.seats ? `${l.seats} seats` : ""].filter(Boolean).join(" · ")}
          </Mu>
        ) : null}
        {short ? (
          <Pill tone="warn" style={{ alignSelf: "flex-start", marginTop: 4 }}>
            {`${l.pax} pax · only ${l.seats} seats`}
          </Pill>
        ) : null}
      </View>
    </View>
  );
}
