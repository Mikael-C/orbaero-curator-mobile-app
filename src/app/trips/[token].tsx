import React, { useState } from "react";
import { View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { api, type ClientLinkState } from "@/lib/api";
import { pickFile } from "@/lib/files";
import { dayShort, money, refText, type Ref } from "@/lib/format";
import { legInfo, type LegPerson, type LegRow } from "@/lib/legPassengers";
import { useLoad } from "@/lib/useLoad";
import { Actions, Button, Card, Field, H1, LoadState, Mu, Notice, Pill, RefId, Row, Screen, Sub, T, LinkText, toast } from "@/components/ui";
import { BreakdownTable, DeskThread, MessageDeskLink, openCuratorFile, openPortalDocument, type BreakdownRow } from "@/components/curator";
import { CancelTripCard, ClientTripPageCard, LegPassengersPanel } from "@/components/trip";
import { toneOf } from "@/components/theme";

interface TripData {
  token: string;
  bookingId: string;
  ref: Ref;
  title: string;
  sub: string[];
  badges: { contract: "signed" | "awaiting"; open: number; missingPassports: number; cancelled: boolean };
  cancellation?: {
    request: { status: string; reason: string; note: string; at: string; answer?: string } | null;
    cancelled: { at: string; reason: string; feePct: number; fee: number; refund: number } | null;
  };
  currency: string;
  invoices: { number: string; label: string; amount: number; open: number; status: { text: string; tone: string } }[];
  canUploadProof: boolean;
  passengers: { id: string; name: string; complete: boolean; nationality: string; passportExpiry: string }[];
  documents: { label: string; ref: Ref | null; bookingId: string; docType?: string; file?: "agreement" | "certificate" | "signed_upload"; ready: boolean }[];
  commission: { pct: number; amount: number; currency: string; note: string; breakdown?: BreakdownRow[] | null };
  legs?: { from: string; to: string; date: string; departs: string; arrives: string }[];
  paxLegs?: { legs: LegRow[]; people: LegPerson[] };
  clientLink?: ClientLinkState | null;
  threadKey?: string;
}

/** One booked trip (web: AgentTripDetailView): flights, payment, passengers, documents, messages, client page, commission. */
export default function TripDetail() {
  const { token: raw } = useLocalSearchParams<{ token: string }>();
  const id = decodeURIComponent(String(raw || ""));
  const { data: t, error, loading, reload, refreshing, onRefresh } = useLoad<TripData>(() => api.curator.trip(id), [id]);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [changing, setChanging] = useState(false);
  const [changeText, setChangeText] = useState("");
  const [sendingChange, setSendingChange] = useState(false);
  const [paxSaved, setPaxSaved] = useState<{ legs: LegRow[]; people: LegPerson[] } | null>(null);
  const [cancelling, setCancelling] = useState(false);

  if (!t)
    return (
      <Screen>
        <LoadState loading={loading} error={error} onRetry={() => reload()} />
      </Screen>
    );

  const paxLegs = paxSaved || t.paxLegs || null;
  const paxSummary = (() => {
    if (!paxLegs || !paxLegs.legs.length) return t.badges.missingPassports > 0 ? `${t.badges.missingPassports} passport${t.badges.missingPassports === 1 ? "" : "s"} missing` : "";
    const infos = paxLegs.legs.map((_, i) => legInfo(paxLegs.legs, paxLegs.people, i)).filter((x) => x.sev !== "flown");
    const unnamed = infos.reduce((a, x) => a + x.unnamed, 0);
    const incomplete = paxLegs.people.filter((p) => ["name", "dob", "nationality", "passport", "expiry"].some((k) => !String((p as any)[k] || "").trim())).length;
    const bits = [unnamed ? `${unnamed} passenger name${unnamed === 1 ? "" : "s"} missing` : "", incomplete ? `${incomplete} passenger${incomplete === 1 ? "" : "s"} with missing details` : ""].filter(Boolean);
    return bits.length ? `${bits.join(" · ")} · complete them at least 48 h before departure` : "";
  })();

  const uploadProof = async () => {
    setNotice(null);
    let file;
    try {
      file = await pickFile({ types: ["application/pdf", "image/*"], maxBytes: 4 * 1024 * 1024 });
    } catch (err: any) {
      setNotice({ tone: "err", text: err?.message || "The file could not be read." });
      return;
    }
    if (!file) return;
    setUploading(true);
    try {
      const res = await api.curator.uploadProof(t.token, { proofUrl: file.dataUrl, proofName: file.name });
      const inv = res?.data?.invoiceNumber || "the open invoice";
      setNotice({ tone: "ok", text: `Proof uploaded for ${inv}. The desk confirms once the money arrives.` });
      toast(`Transfer proof sent to the desk for ${inv}.`);
      reload("silent");
    } catch (err: any) {
      setNotice({ tone: "err", text: err?.message || "The proof could not be uploaded." });
      toast(err?.message || "The proof could not be uploaded.", "error");
    } finally {
      setUploading(false);
    }
  };

  const askChange = async () => {
    if (!changeText.trim()) return;
    setSendingChange(true);
    try {
      await api.curator.askTripChange(t.token, changeText.trim());
      setChanging(false);
      setChangeText("");
      setNotice({ tone: "ok", text: "Sent to the desk. You see the revised trip here once it is saved." });
      toast("Change request sent to the desk.");
    } catch (err: any) {
      toast(err?.message || "The change could not be sent.", "error");
    } finally {
      setSendingChange(false);
    }
  };

  const tripPath = `/agent/trips/${encodeURIComponent(t.token)}`;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Stack.Screen options={{ title: refText(t.ref) || "Trip" }} />
      <H1>
        <RefId value={t.ref} size={22} />
      </H1>
      <T bold>{t.title}</T>
      <Sub>{t.sub.join(" · ")}</Sub>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 6 }}>
        {t.badges.cancelled ? (
          <Pill tone="bad">Cancelled</Pill>
        ) : t.badges.contract !== "signed" ? (
          <Pill tone="warn">Contract awaiting signature</Pill>
        ) : t.badges.open > 0 ? (
          <Pill tone="warn">Booked · awaiting payment</Pill>
        ) : (
          <Pill tone="ok">Paid</Pill>
        )}
        <MessageDeskLink threadKey={t.threadKey || `TRI-${t.token}`} />
      </View>
      <Mu style={{ marginBottom: 12 }}>
        {t.badges.cancelled ? "This trip was cancelled." : [t.badges.open > 0 ? `${money(t.badges.open, t.currency)} open` : "", paxSummary].filter(Boolean).join(" · ") || "Everything is in place."}
      </Mu>
      {!t.badges.cancelled ? (
        <Actions style={{ marginBottom: 12 }}>
          {t.badges.contract === "signed" ? <Button title="Ask for a change" small onPress={() => setChanging((x) => !x)} /> : null}
          <Button title={t.cancellation?.request?.status === "requested" ? "Cancellation requested" : "Cancel trip…"} small onPress={() => setCancelling((x) => !x)} />
        </Actions>
      ) : null}

      {t.badges.cancelled && t.cancellation?.cancelled ? (
        <Notice tone="bad">
          {`Cancelled · ${t.cancellation.cancelled.reason} · fee ${t.cancellation.cancelled.feePct} % (${money(t.cancellation.cancelled.fee, t.currency)})${
            t.cancellation.cancelled.refund > 0.005 ? ` · ${money(t.cancellation.cancelled.refund, t.currency)} refunded to the client` : ""
          }`}
        </Notice>
      ) : null}

      {cancelling && !t.badges.cancelled ? (
        <CancelTripCard bookingId={t.bookingId} tripRef={refText(t.ref)} request={t.cancellation?.request || null} onClose={() => setCancelling(false)} onDone={() => reload("silent")} />
      ) : null}

      {changing ? (
        <Card title={`Ask for a change · ${refText(t.ref)}`}>
          <Mu style={{ marginBottom: 8 }}>The desk revises the booking: date, route or aircraft changes need a revised agreement; same-day times are only logged.</Mu>
          <Field value={changeText} onChangeText={setChangeText} multiline rows={3} placeholder="e.g. Move the return flight one day later" autoFocus />
          <Actions style={{ justifyContent: "flex-end" }}>
            <Button title="Cancel" onPress={() => setChanging(false)} />
            <Button title={sendingChange ? "Sending…" : "Send to the desk"} variant="primary" onPress={askChange} disabled={sendingChange || !changeText.trim()} />
          </Actions>
        </Card>
      ) : null}

      <Card title="Flights">
        {(t.legs || []).length === 0 ? (
          <Mu>No flights on this trip.</Mu>
        ) : (
          (t.legs || []).map((l, i) => (
            <Row
              key={i}
              first={i === 0}
              label={
                <T>
                  Leg {i + 1} · {l.from} → {l.to}
                </T>
              }
              value={<Mu style={{ textAlign: "right" }}>{`${l.date ? dayShort(l.date) : "—"}${l.departs ? ` · ${l.departs}` : ""}${l.arrives ? ` → ${l.arrives}` : ""} LT`}</Mu>}
            />
          ))
        )}
      </Card>

      <Card title="Payment">
        {t.invoices.length === 0 ? (
          <Mu>No invoice yet. It appears here when the desk issues it.</Mu>
        ) : (
          t.invoices.map((inv, i) => (
            <Row
              key={inv.number}
              first={i === 0}
              align="flex-start"
              label={
                <View>
                  <RefId value={inv.number} size={14} />
                  <Mu>{inv.label}</Mu>
                </View>
              }
              value={
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <T>{money(inv.amount, t.currency, 2)}</T>
                  <Pill tone={toneOf(inv.status.tone)}>{inv.status.text}</Pill>
                </View>
              }
            />
          ))
        )}
        {t.canUploadProof ? <Button title={uploading ? "Uploading…" : "Upload transfer proof"} onPress={uploadProof} disabled={uploading} style={{ marginTop: 8 }} /> : null}
        {notice ? (
          <Notice tone={notice.tone === "ok" ? "ok" : "bad"} style={{ marginTop: 10 }}>
            {notice.text}
          </Notice>
        ) : null}
      </Card>

      {paxLegs && paxLegs.legs.length > 0 ? (
        <LegPassengersPanel
          legs={paxLegs.legs}
          people={paxLegs.people}
          canEdit={!t.badges.cancelled}
          isCancelled={Boolean(t.badges.cancelled)}
          onSave={async (people, what) => {
            try {
              const r = await api.curator.savePassengers(t.bookingId || t.token, people, what);
              if (r?.data && Array.isArray(r.data.legs) && Array.isArray(r.data.people)) setPaxSaved(r.data);
              else reload("silent");
            } catch (err: any) {
              toast(err?.message || "The passengers could not be saved.", "error");
              throw err;
            }
          }}
        />
      ) : (
        <Card title="Passengers">
          <Mu>No passengers on the manifest yet.</Mu>
        </Card>
      )}

      <Card title="Documents">
        {t.documents.length === 0 ? <Mu>Documents show here as soon as the desk produces them.</Mu> : null}
        {t.documents.map((d, i) => (
          <Row
            key={`${d.docType || d.file}-${i}`}
            first={i === 0}
            label={
              <View>
                {d.ref ? <RefId value={d.ref} size={14} /> : null}
                <Mu>{d.label}</Mu>
              </View>
            }
            value={
              d.ready ? (
                <LinkText onPress={() => (d.file ? openCuratorFile(d.bookingId, d.file) : openPortalDocument(tripPath, d.label))}>{d.file ? "Download" : "PDF"}</LinkText>
              ) : (
                <Mu>when ready</Mu>
              )
            }
          />
        ))}
      </Card>

      <Card title="Messages with the desk">
        <DeskThread threadKey={t.threadKey || `TRI-${t.token}`} />
      </Card>

      {t.clientLink ? <ClientTripPageCard tripId={t.bookingId || t.token} initial={t.clientLink} /> : null}

      <Card title="Your commission">
        {t.commission.breakdown && t.commission.breakdown.length > 0 ? (
          <BreakdownTable rows={t.commission.breakdown} currency={t.commission.currency} total={t.commission.amount} />
        ) : (
          <Row first label={`${t.commission.pct} % mark-up`} value={<T bold>{money(t.commission.amount, t.commission.currency, 2)}</T>} />
        )}
        <Mu style={{ marginTop: 6 }}>{t.commission.note}</Mu>
      </Card>
    </Screen>
  );
}
