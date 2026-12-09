import React, { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Stack, router, useLocalSearchParams, type Href } from "expo-router";
import { api } from "@/lib/api";
import { emit } from "@/lib/events";
import { dayShort, money, refText, stamp, type Ref } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { Actions, Button, Card, Field, H1, LinkText, LoadState, Mu, Pill, RefId, Row, Screen, Sub, T, toast } from "@/components/ui";
import { Bubble, ConfirmQuoteButton, UploadSignedSheet, openCuratorFile, openPortalDocument } from "@/components/curator";

interface RequestDetail {
  id: string;
  ref: Ref;
  status: string;
  statusLabel: string;
  createdAt: string;
  client: string;
  owner: string;
  clientEmail: string;
  tripType: string;
  route: string;
  legs: { n: number; from: string; to: string; date: string; time: string; aircraft: { categoryLabel?: string; category?: string; model?: string; why?: string } | null }[];
  pax: number;
  luggage: string;
  pets: { name?: string; species?: string; breed?: string; weightKg?: number; travels?: string }[];
  services: string[];
  notes: string;
  marginPct?: number;
  tokensUsed: number;
  quotes: { ref: Ref; href: string; price: number; currency: string; at: string; booked: boolean }[];
  messages: { id: string; from: string; fromDesk: boolean; text: string; at: string }[];
  deal?: {
    state: "quoted" | "confirmed" | "agreement_sent" | "signed_uploaded" | "booked";
    quoteId?: string;
    quoteRef?: Ref;
    agreementRef?: Ref;
    expired?: boolean;
    sentAt?: string;
    uploadedAt?: string;
    tripHref?: string;
    tripRef?: Ref;
  } | null;
  documents?: { label: string; ref: Ref | null; bookingId: string; docType?: string; file?: "signed_upload" | "agreement" | "certificate"; at?: string }[];
}

const appHref = (h?: string) => {
  const m = String(h || "").match(/^\/agent\/(quotes|trips|requests)\/([^/?#]+)/);
  return m ? `/${m[1]}/${m[2]}` : "";
};

/** One request (web: AgentRequestDetailView): next step, route and aircraft, documents, quotes, messages. */
export default function RequestDetail() {
  const { id: raw } = useLocalSearchParams<{ id: string }>();
  const id = decodeURIComponent(String(raw || ""));
  const { data: r, error, loading, reload, refreshing, onRefresh } = useLoad<RequestDetail>(() => api.curator.requestDetail(id), [id], { pollMs: 30000 });
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  // Opening the request reads the desk's replies: refresh the counts
  const announced = useRef("");
  useEffect(() => {
    if (!r || announced.current === id) return;
    announced.current = id;
    emit("messages-changed");
  }, [r, id]);

  if (!r)
    return (
      <Screen>
        <LoadState loading={loading} error={error} onRetry={() => reload()} />
      </Screen>
    );

  const send = async () => {
    if (!text.trim()) return;
    setSending(true);
    try {
      await api.curator.messageDesk(r.id, text.trim());
      setText("");
      toast(`Message sent to the desk on ${r.id}.`);
      reload("silent");
    } catch (err: any) {
      toast(err?.message || "The message could not be sent.", "error");
    } finally {
      setSending(false);
    }
  };

  const tone = r.status === "declined" ? "gr" : r.status === "completed" ? "warn" : "inf";
  const deal = r.deal;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Stack.Screen options={{ title: refText(r.ref) || "Request" }} />
      <H1>
        <RefId value={r.ref} size={22} />
      </H1>
      <T bold>{r.route}</T>
      <Sub>
        {[r.client, r.owner && r.owner !== r.client ? r.owner : "", `${r.pax} pax`, `sent ${stamp(r.createdAt)}`, `${r.tokensUsed} token${r.tokensUsed === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
      </Sub>
      <Pill tone={tone} style={{ marginBottom: 12 }}>
        {r.statusLabel}
      </Pill>

      {deal ? (
        <Card title="Next step">
          {deal.state === "booked" ? (
            <View>
              <T>
                Booked{deal.tripRef ? ` as ${refText(deal.tripRef)}` : ""}. The trip is under Trips.
              </T>
              {deal.tripHref ? <Button title="Open trip" variant="primary" onPress={() => router.push((appHref(deal.tripHref) || "/trips") as Href)} style={{ marginTop: 10 }} /> : null}
            </View>
          ) : deal.state === "quoted" ? (
            <View>
              <T>
                {deal.expired
                  ? `Quote ${refText(deal.quoteRef)} has expired. Message the desk for a new one.`
                  : `Quote ${refText(deal.quoteRef)} is ready. If your client agrees, confirm it and the desk sends the charter agreement.`}
              </T>
              <Actions style={{ marginTop: 10 }}>
                {deal.quoteId ? <Button title="Open quote" onPress={() => router.push(`/quotes/${encodeURIComponent(deal.quoteId!)}`)} /> : null}
                {!deal.expired && deal.quoteId ? <ConfirmQuoteButton quoteId={deal.quoteId} refLabel={refText(deal.quoteRef)} onDone={() => reload("silent")} /> : null}
              </Actions>
            </View>
          ) : deal.state === "confirmed" ? (
            <T>You confirmed {refText(deal.quoteRef)}. The desk is preparing the charter agreement; it shows here when it is sent.</T>
          ) : deal.state === "agreement_sent" ? (
            <View>
              <T>Charter agreement {refText(deal.agreementRef)} is ready. Send your client the signing link from the quote, or have them sign it and upload the signed copy.</T>
              <Actions style={{ marginTop: 10 }}>
                {deal.quoteId ? <Button title="Open quote and agreement" onPress={() => router.push(`/quotes/${encodeURIComponent(deal.quoteId!)}`)} /> : null}
                <Button title="Upload signed agreement" variant="gold" onPress={() => setUploadOpen(true)} />
              </Actions>
            </View>
          ) : (
            <View>
              <T>Signed {refText(deal.agreementRef)} sent to the desk. They confirm it and book the trip.</T>
              {deal.quoteId ? <LinkText onPress={() => openCuratorFile(String(deal.quoteId), "signed_upload")} style={{ marginTop: 8 }}>View signed copy</LinkText> : null}
            </View>
          )}
        </Card>
      ) : null}

      <Card title="Route and aircraft">
        {r.legs.map((l, i) => (
          <Row
            key={l.n}
            first={i === 0}
            align="flex-start"
            label={
              <View>
                <T bold>
                  Leg {l.n} · {l.from} → {l.to}
                </T>
                <Mu>
                  {dayShort(l.date)}
                  {l.time ? ` ${l.time} LT` : ""}
                </Mu>
                {l.aircraft ? (
                  <Mu>
                    {[l.aircraft.categoryLabel || l.aircraft.category, l.aircraft.model].filter(Boolean).join(" · ") || "Any aircraft"}
                    {l.aircraft.why ? ` — ${l.aircraft.why}` : ""}
                  </Mu>
                ) : null}
              </View>
            }
          />
        ))}
      </Card>

      <Card title="Passengers, luggage, pets and services">
        <Row first label="Passengers" value={String(r.pax)} />
        <Row label="Luggage" value={r.luggage || "—"} />
        <Row
          label="Pets"
          value={r.pets.length ? r.pets.map((p) => [p.name, p.species, p.breed, p.weightKg ? `${p.weightKg} kg` : "", p.travels].filter(Boolean).join(" · ")).join("; ") : "None"}
        />
        <Row label="Services" value={r.services.length ? r.services.join(", ") : "None"} />
        <Row label="Your margin" value={r.marginPct != null ? `${r.marginPct} %` : "—"} />
        <Row label="Note to the desk" value={r.notes || "—"} />
      </Card>

      <Card title="Documents">
        {!r.documents || r.documents.length === 0 ? (
          <Mu>Documents the desk sends for this request show here.</Mu>
        ) : (
          r.documents.map((d, i) => (
            <Row
              key={`doc-${i}`}
              first={i === 0}
              label={
                <View>
                  <T>{d.label}</T>
                  <Mu>
                    {d.ref ? refText(d.ref) : ""}
                    {d.at ? ` · ${stamp(d.at)}` : ""}
                  </Mu>
                </View>
              }
              value={
                <LinkText
                  onPress={() =>
                    d.file
                      ? openCuratorFile(d.bookingId, d.file)
                      : openPortalDocument(deal?.quoteId ? `/agent/quotes/${encodeURIComponent(deal.quoteId)}` : `/agent/requests/${encodeURIComponent(r.id)}`, d.label)
                  }
                >
                  {d.file ? "Download" : "PDF"}
                </LinkText>
              }
            />
          ))
        )}
      </Card>

      <Card title="Quotes from this request">
        {r.quotes.length === 0 ? (
          <Mu>No quote yet. It shows here as soon as the desk completes it.</Mu>
        ) : (
          r.quotes.map((q, i) => (
            <Row
              key={q.href + refText(q.ref)}
              first={i === 0}
              onPress={() => {
                const h = appHref(q.href);
                if (h) router.push(h as Href);
              }}
              label={
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <RefId value={q.ref} />
                  {q.booked ? <Pill tone="ok">Booked</Pill> : null}
                </View>
              }
              value={money(q.price, q.currency)}
            />
          ))
        )}
      </Card>

      <Card title="Messages with the desk">
        {r.messages.length === 0 ? <Mu>No messages yet.</Mu> : null}
        {r.messages.map((m) => (
          <Bubble key={m.id} mine={!m.fromDesk} who={m.fromDesk ? `${m.from} · desk` : "You"} at={m.at} text={m.text} />
        ))}
        <Field value={text} onChangeText={setText} multiline rows={3} placeholder="Ask about this request…" style={{ marginTop: 10 }} />
        <Actions style={{ justifyContent: "flex-end" }}>
          <Button title={sending ? "Sending…" : "Send"} variant="primary" onPress={send} disabled={sending || !text.trim()} />
        </Actions>
      </Card>

      <UploadSignedSheet
        visible={uploadOpen}
        target={{ requestId: r.id }}
        refLabel={refText(deal?.agreementRef)}
        defaultSigner={r.owner || r.client}
        onClose={() => setUploadOpen(false)}
        onDone={() => reload("silent")}
      />
    </Screen>
  );
}
