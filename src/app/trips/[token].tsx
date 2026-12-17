import React, { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { api, type ClientLinkState } from "@/lib/api";
import { pickFile, takePhoto, type PickedFile } from "@/lib/files";
import { cardPriceOf, dayShort, money, refText, type Ref } from "@/lib/format";
import { legInfo, whenLabel, type LegPerson, type LegRow } from "@/lib/legPassengers";
import { placesOf } from "@/lib/places";
import { useLoad } from "@/lib/useLoad";
import { useTheme } from "@/theme/ThemeProvider";
import { alpha } from "@/theme/tokens";
import { F, type as TY } from "@/theme/typography";
import { openCuratorFile, openDocumentPage, openPortalDocument, type BreakdownRow } from "@/components/curator";
import { Icon } from "@/components/icons";
import { LiveDot, Rise } from "@/components/motion";
import { ShareSheet, type ShareSpec } from "@/components/sheets";
import { TicketCard } from "@/components/TicketCard";
import { CancelTripCard, ClientTripPageCard, LegPassengersPanel, type PassportScanInfo } from "@/components/trip";
import {
  Button,
  DateField,
  ErrorBanner,
  Field,
  GradientButton,
  IconButton,
  Label,
  Mu,
  Notice,
  PillButton,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Select,
  Sheet,
  Skeleton,
  StatusChip,
  toast
} from "@/components/ui";
import { toneOf } from "@/components/theme";

interface TripData {
  token: string;
  bookingId: string;
  ref: Ref;
  title: string;
  sub: string[];
  client?: string;
  clientWhatsapp?: string;
  clientEmail?: string;
  aircraft?: string;
  tailNumber?: string;
  flightWatch?: { status?: string; label?: string; remaining?: string } | null;
  badges: { contract: "signed" | "awaiting"; open: number; missingPassports: number; cancelled: boolean };
  cancellation?: {
    request: { status: string; reason: string; note: string; at: string; answer?: string } | null;
    cancelled: { at: string; reason: string; feePct: number; fee: number; refund: number } | null;
  };
  currency: string;
  invoices: { number: string; label: string; amount: number; open: number; dueAt?: string; status: { text: string; tone: string } }[];
  canUploadProof: boolean;
  passengers: { id: string; name: string; complete: boolean; nationality: string; passportExpiry: string }[];
  documents: { label: string; ref: Ref | null; bookingId: string; docType?: string; file?: "agreement" | "certificate" | "signed_upload"; ready: boolean }[];
  commission: { pct: number; amount: number; currency: string; note: string; breakdown?: BreakdownRow[] | null };
  legs?: { from: string; to: string; date: string; departs: string; arrives: string }[];
  paxLegs?: { legs: LegRow[]; people: LegPerson[] };
  passportScans?: PassportScanInfo[];
  clientLink?: ClientLinkState | null;
  threadKey?: string;
}

type Tab = "flights" | "passengers" | "payment" | "docs";

/** 04 Trip: boarding pass, flight watch, Flights / Passengers / Payment / Docs, Folio, commission, change and cancel. */
export default function TripDetail() {
  const { p } = useTheme();
  const params = useLocalSearchParams<{ token: string; tab?: string; remind?: string; change?: string }>();
  const id = decodeURIComponent(String(params.token || ""));
  const { data: t, error, reload, refreshing, onRefresh } = useLoad<TripData>(() => api.curator.trip(id), [id]);
  const [tab, setTab] = useState<Tab>((["flights", "passengers", "payment", "docs"].includes(String(params.tab)) ? params.tab : "passengers") as Tab);
  const [paxSaved, setPaxSaved] = useState<{ legs: LegRow[]; people: LegPerson[] } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [changing, setChanging] = useState(params.change === "1");
  const [cancelling, setCancelling] = useState(false);
  const [share, setShare] = useState<ShareSpec | null>(null);
  const [proofChoice, setProofChoice] = useState(false);
  // Photos sent in this visit show at once, before the server list catches up
  const [sentScans, setSentScans] = useState<PassportScanInfo[]>([]);
  const scans = useMemo(() => {
    const server = t?.passportScans || [];
    const pending = sentScans.filter((x) => !server.some((y) => y.id === x.id));
    return [...pending, ...server];
  }, [t?.passportScans, sentScans]);

  const paxLegs = paxSaved || t?.paxLegs || null;
  const infos = useMemo(() => (paxLegs ? paxLegs.legs.map((_, i) => legInfo(paxLegs.legs, paxLegs.people, i)) : []), [paxLegs]);
  const openInvoice = t?.invoices.find((i) => i.open > 0);

  // "Remind" from Home opens the payment reminder straight away
  useEffect(() => {
    if (t && params.remind === "1" && openInvoice) remind();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(t)]);

  if (!t)
    return (
      <Screen topInset>
        <ScreenHeader title="Trip" />
        {error ? <ErrorBanner text={error} onRetry={() => reload()} /> : <Skeleton rows={3} height={170} />}
      </Screen>
    );

  const ps = placesOf((t.legs || []).length ? [t.legs![0].from, ...t.legs!.map((l) => l.to)].join(" → ") : t.title);
  const round = ps.length === 3 && ps[0].code === ps[2].code;
  const fromCodes = ps.length ? (round ? `${ps[0].city || ps[0].code} ⇄ ${ps[1].city || ps[1].code}` : ps.map((x) => x.city || x.code).join(" → ")) : "";
  // The back end's title already reads "Lagos ⇄ Enugu"; city names from the airport list otherwise
  const titleText = t.title && !/\b[A-Z0-9]{4}\b/.test(t.title) ? t.title : fromCodes || t.title;
  const leg1 = t.legs?.[0];
  const ret = round ? t.legs?.[1] : undefined;
  const lastTo = t.legs?.[t.legs.length - 1]?.to;
  const seats = paxLegs?.legs[0]?.pax || t.passengers.length;
  const named = infos[0]?.named ?? t.passengers.length;
  const statusWord = t.badges.cancelled ? "Cancelled" : t.badges.contract !== "signed" ? "Awaiting signature" : t.badges.open > 0 ? "Booked" : "Paid";
  const paxAlert = infos.some((x) => x.sev === "warn" || x.sev === "bad") || t.badges.missingPassports > 0;
  const payAlert = t.badges.open > 0;
  const thread = t.threadKey || `TRI-${t.token}`;
  const client = t.client || t.sub?.[0] || "";

  const remind = () => {
    const inv = openInvoice;
    if (!inv) return;
    setShare({
      title: `Payment reminder · ${inv.number}`,
      reference: inv.number,
      activity: `${money(inv.open, t.currency)} open${inv.dueAt ? ` · due ${dayShort(inv.dueAt)}` : ""}`,
      message: `Hello${client ? ` ${client}` : ""}, a friendly reminder: ${money(inv.open, t.currency)} is open for your flight ${titleText}${leg1?.date ? ` on ${dayShort(leg1.date)}` : ""} (invoice ${inv.number}). Bank transfer details are on the invoice. Thank you!`,
      getLink: async () => {
        try {
          const r = await api.curator.documentLink(t.bookingId || t.token, { docType: "invoice", ref: inv.number });
          if (r?.data?.url) return r.data.url;
        } catch {
          /* no secure link service yet: fall back to the Folio */
        }
        return t.clientLink?.state === "shared" ? t.clientLink.url : null;
      },
      textOnlyFallback: true,
      whatsapp: t.clientWhatsapp,
      email: t.clientEmail,
      formats: ["link"]
    });
  };

  const sendProof = async (file: PickedFile) => {
    setUploading(true);
    setNotice(null);
    try {
      const res = await api.curator.uploadProof(t.token, { proofUrl: file.dataUrl, proofName: file.name });
      const inv = res?.data?.invoiceNumber || "the open invoice";
      setNotice({ tone: "ok", text: `Proof uploaded for ${inv}. The desk confirms the payment once the money arrives.` });
      reload("silent");
    } catch (err: any) {
      setNotice({ tone: "bad", text: err?.message || "The proof could not be uploaded." });
    } finally {
      setUploading(false);
    }
  };
  const proof = async (how: "camera" | "file") => {
    setProofChoice(false);
    try {
      const f = how === "camera" ? await takePhoto({ maxBytes: 4 * 1024 * 1024, name: "transfer-proof" }) : await pickFile({ types: ["application/pdf", "image/*"], maxBytes: 4 * 1024 * 1024 });
      if (f) await sendProof(f);
    } catch (err: any) {
      setNotice({ tone: "bad", text: err?.message || "The file could not be read." });
    }
  };

  const tripPath = `/agent/trips/${encodeURIComponent(t.token)}`;
  const openDoc = (d: TripData["documents"][number]) => {
    if (d.file) return openCuratorFile(d.bookingId, d.file);
    // The quote and an agreement still to sign open on the quote screen in the app
    if (d.docType === "quotation" || d.docType === "charter_agreement") return router.push(`/quotes/${encodeURIComponent(d.bookingId)}`);
    // Invoices and the flight brief: the same document as the web portal
    if ((d.docType === "invoice" || d.docType === "flight_brief") && d.bookingId) return openDocumentPage(d.bookingId, d.docType, d.label);
    openPortalDocument(tripPath, d.label);
  };

  return (
    <Screen topInset gap={16} refreshing={refreshing} onRefresh={onRefresh}>
      <ScreenHeader
        eyebrow={refText(t.ref)}
        mono
        title={titleText}
        right={<IconButton icon="message" label="Message desk" color={p.gold} onPress={() => router.push(`/conversation/${encodeURIComponent(thread)}`)} />}
      />

      {t.badges.cancelled && t.cancellation?.cancelled ? (
        <Notice tone="bad">
          {`Cancelled · ${t.cancellation.cancelled.reason} · fee ${t.cancellation.cancelled.feePct} % (${money(t.cancellation.cancelled.fee, t.currency)})${
            t.cancellation.cancelled.refund > 0.005 ? ` · ${money(t.cancellation.cancelled.refund, t.currency)} refunded to the client` : ""
          }`}
        </Notice>
      ) : null}

      <Rise>
        <TicketCard
          topLeft={client || "OrbAero"}
          topRight={t.aircraft || t.sub?.find((x) => /citation|global|falcon|challenger|gulfstream|legacy|phenom|learjet|hawker|praetor|embraer|bombardier/i.test(x)) || ""}
          from={ps[0]?.code || leg1?.from || "—"}
          to={(round ? ps[1]?.code : ps[ps.length - 1]?.code) || leg1?.to || "—"}
          fromLine={leg1 ? [leg1.departs, dayShort(leg1.date)].filter(Boolean).join(" · ") : ""}
          toLine={leg1?.arrives ? `${leg1.arrives} LT` : lastTo || ""}
          cells={[
            { label: ret ? "Return" : "Legs", value: ret ? dayShort(ret.date) : String((t.legs || []).length || 1) },
            { label: "Passengers", value: seats ? `${named} of ${seats} named` : "—" },
            { label: "Status", value: statusWord }
          ]}
        />
      </Rise>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 20, backgroundColor: p.surface, borderWidth: 1, borderColor: alpha(p.sky, 0.25) }}>
        <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: alpha(p.sky, 0.14), alignItems: "center", justifyContent: "center" }}>
          <Icon name="radar" size={20} color={p.sky} />
          {t.tailNumber ? (
            <View style={{ position: "absolute", top: 6, right: 6 }}>
              <LiveDot color={p.sky} size={7} />
            </View>
          ) : null}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.body600, fontSize: 14, color: p.text }}>Flight watch</Text>
          <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted, marginTop: 2 }}>
            {t.tailNumber
              ? [t.tailNumber, t.flightWatch?.label || t.flightWatch?.status || "Aircraft assigned", t.flightWatch?.remaining].filter(Boolean).join(" · ")
              : "Live tracking starts once the tail is on the flight brief"}
          </Text>
        </View>
      </View>

      <SegmentedControl
        soft
        value={tab}
        onChange={setTab}
        options={[
          { value: "flights", label: "Flights" },
          { value: "passengers", label: "Passengers", dot: paxAlert && !t.badges.cancelled },
          { value: "payment", label: "Payment", dot: payAlert && !t.badges.cancelled },
          { value: "docs", label: "Docs" }
        ]}
      />

      {tab === "flights" ? (
        <Rise style={{ gap: 8 }}>
          {(t.legs || []).length === 0 ? <Mu>No flights on this trip.</Mu> : null}
          {(t.legs || []).map((l, i) => {
            const x = infos[i];
            const blocked = x && x.issues.length && x.sev !== "flown";
            return (
              <View key={i} style={{ padding: 14, borderRadius: 16, backgroundColor: p.surface }}>
                <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }}>
                  Leg {i + 1}
                  {x?.hoursToGo !== null && x?.hoursToGo !== undefined ? ` · ${x.hoursToGo < 0 ? "flown" : x.hoursToGo <= 48 ? `in ${Math.round(x.hoursToGo)} h` : `in ${Math.floor(x.hoursToGo / 24)} days`}` : ""}
                </Text>
                <Text style={{ fontFamily: F.body700, fontSize: 15, color: p.text, marginTop: 4 }}>
                  {l.from} → {l.to} · {dayShort(l.date)}
                  {l.departs ? ` · ${l.departs}${l.arrives ? `–${l.arrives}` : ""} LT` : ""}
                </Text>
                {blocked ? (
                  <Text style={{ fontFamily: F.body500, fontSize: 12, marginTop: 4, color: x.sev === "bad" ? p.red : p.amber }}>Brief blocked · {x.issues.join(" · ")}</Text>
                ) : x && x.sev === "ok" ? (
                  <Text style={{ fontFamily: F.body500, fontSize: 12, marginTop: 4, color: p.green }}>Passengers ready{whenLabel(x.hoursToGo) ? ` · ${whenLabel(x.hoursToGo)}` : ""}</Text>
                ) : null}
              </View>
            );
          })}
        </Rise>
      ) : null}

      {tab === "passengers" ? (
        <Rise>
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
              scans={scans}
              loadScanImage={async (sc) => {
                const r = await api.curator.passportScanImage(t.bookingId || t.token, sc.id);
                if (!r?.data?.dataUrl) throw new Error("The photo could not be opened.");
                return r.data.dataUrl;
              }}
              onScan={async (personKey, photo) => {
                const person = paxLegs?.people.find((x) => x.key === personKey);
                const tempId = `local-${Date.now().toString(36)}`;
                const local: PassportScanInfo = {
                  id: tempId,
                  personKey: personKey || "",
                  personName: person?.name || "",
                  status: "sending",
                  createdAt: new Date().toISOString(),
                  localUri: photo.dataUrl
                };
                setSentScans((list) => [local, ...list]);
                try {
                  const r = await api.curator.scanPassport(t.bookingId || t.token, { personKey, image: photo.dataUrl, fileName: photo.name });
                  const id = String(r?.data?.id || tempId);
                  setSentScans((list) => list.map((x) => (x.id === tempId ? { ...x, id, status: "new" } : x)));
                  toast("Passport photo sent. The desk reads it and fills in the details.");
                  reload("silent");
                } catch (err: any) {
                  setSentScans((list) => list.filter((x) => x.id !== tempId));
                  if (err?.status === 404) toast("Passport scanning is not switched on yet. Type the details instead.", "error");
                  else throw err;
                }
              }}
            />
          ) : (
            <Mu>No passengers on the manifest yet.</Mu>
          )}
        </Rise>
      ) : null}

      {tab === "payment" ? (
        <Rise style={{ gap: 10 }}>
          {t.invoices.length === 0 ? <Mu>No invoice yet. It appears here when the desk issues it.</Mu> : null}
          {t.invoices.map((inv) => {
            const open = inv.open > 0;
            return (
              <View key={inv.number} style={{ padding: 16, borderRadius: 20, backgroundColor: p.surface, gap: 12 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                  <Text style={{ fontFamily: F.mono500, fontSize: 12, color: p.textMuted }}>{inv.number}</Text>
                  <StatusChip kind={open ? "action" : toneOf(inv.status.tone) === "ok" ? "done" : "waiting"}>
                    {open ? `Open${inv.dueAt ? ` · due ${dayShort(inv.dueAt)}` : ""}` : inv.status.text}
                  </StatusChip>
                </View>
                <Text style={{ fontFamily: F.sora700, fontSize: 30, color: p.text }}>{money(open ? inv.open : inv.amount, t.currency, 2)}</Text>
                <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted, marginTop: -6 }}>{inv.label}</Text>
                {open ? (
                  <View style={{ borderRadius: 14, backgroundColor: p.background, padding: 12, gap: 6 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <Text style={{ fontFamily: F.body500, fontSize: 13, color: p.textMuted }}>Bank transfer (by the deadline)</Text>
                      <Text style={{ fontFamily: F.mono700, fontSize: 13, color: p.text }}>{money(inv.open, t.currency)}</Text>
                    </View>
                    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <Text style={{ fontFamily: F.body500, fontSize: 13, color: p.textMuted }}>Card (+3 %, rounded up)</Text>
                      <Text style={{ fontFamily: F.mono700, fontSize: 13, color: p.text }}>{money(cardPriceOf(inv.open), t.currency)}</Text>
                    </View>
                  </View>
                ) : null}
                {open ? (
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Pressable onPress={remind} accessibilityRole="button" style={{ flex: 1, minHeight: 48, borderRadius: 14, backgroundColor: p.gold, alignItems: "center", justifyContent: "center" }}>
                      <Text style={{ fontFamily: F.body700, fontSize: 13, color: p.onGold }}>Remind client</Text>
                    </Pressable>
                    {t.canUploadProof ? (
                      <Button title={uploading ? "Uploading…" : "Upload proof"} variant="outline" onPress={() => setProofChoice(true)} disabled={uploading} busy={uploading} style={{ flex: 1, minHeight: 48 }} />
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
          {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
        </Rise>
      ) : null}

      {tab === "docs" ? (
        <Rise style={{ gap: 8 }}>
          <Pressable onPress={() => router.push(`/trip-documents/${encodeURIComponent(t.token)}`)} accessibilityRole="button" style={{ minHeight: 48, borderRadius: 14, backgroundColor: p.surface2, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontFamily: F.body700, fontSize: 13, color: p.text }}>Open documents by stage ›</Text>
          </Pressable>
          {t.documents.length === 0 ? <Mu>Documents show here as soon as the desk produces them.</Mu> : null}
          {t.documents.map((d, i) => (
            <Pressable
              key={`${d.docType || d.file}-${i}`}
              onPress={() => d.ready && openDoc(d)}
              disabled={!d.ready}
              accessibilityRole="button"
              accessibilityLabel={`${d.label} ${d.ref ? refText(d.ref) : ""}${d.ready ? "" : ", not ready yet"}`}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: p.surface, opacity: d.ready ? 1 : 0.6 }}
            >
              <Text style={{ fontFamily: F.mono500, fontSize: 11, color: p.sky, width: 44 }}>{d.file ? "FILE" : "PDF"}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: F.body700, fontSize: 13, color: p.text }}>{d.ref ? refText(d.ref) : d.label}</Text>
                <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted }}>{d.ref ? d.label : d.ready ? "Ready" : "When ready"}</Text>
              </View>
            </Pressable>
          ))}
        </Rise>
      ) : null}

      {t.clientLink ? (
        <ClientTripPageCard
          tripId={t.bookingId || t.token}
          initial={t.clientLink}
          onShare={(url) =>
            setShare({
              title: "Your OrbAero Folio",
              reference: refText(t.ref),
              message: `Hello${client ? ` ${client}` : ""}, here is your trip page for ${titleText}: flights, boarding passes and contacts in one place.`,
              getLink: async () => url,
              whatsapp: t.clientWhatsapp,
              email: t.clientEmail,
              formats: ["link"]
            })
          }
        />
      ) : null}

      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20, backgroundColor: alpha(p.green, 0.08) }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }}>Your commission{t.commission.pct ? ` · ${t.commission.pct} %` : ""}</Text>
          <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted, marginTop: 2 }}>{t.commission.note || "Paid 1 week after the flight"}</Text>
        </View>
        <Text style={{ fontFamily: F.mono700, fontSize: 20, color: p.green }}>{money(t.commission.amount, t.commission.currency)}</Text>
      </View>

      {!t.badges.cancelled ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button title="Ask for a change" variant="outline" onPress={() => setChanging(true)} style={{ flex: 1 }} disabled={t.badges.contract !== "signed"} />
          <Button
            title={t.cancellation?.request?.status === "requested" ? "Cancellation requested" : "Cancel trip…"}
            variant="danger"
            onPress={() => setCancelling(true)}
            style={{ flex: 1 }}
          />
        </View>
      ) : null}

      <AskChangeSheet visible={changing} onClose={() => setChanging(false)} tripRef={refText(t.ref)} legs={t.legs || []} onSend={async (message) => {
        await api.curator.askTripChange(t.token, message);
        toast("Change request sent to the desk. Any price change comes back as a new version.");
        setChanging(false);
      }} />

      <Sheet visible={cancelling} title={`Cancel ${refText(t.ref)}`} onClose={() => setCancelling(false)}>
        <CancelTripCard bare bookingId={t.bookingId} tripRef={refText(t.ref)} request={t.cancellation?.request || null} onClose={() => setCancelling(false)} onDone={() => reload("silent")} />
      </Sheet>

      <Sheet visible={proofChoice} title="Upload the transfer proof" onClose={() => setProofChoice(false)}>
        <Mu style={{ marginBottom: 14 }}>The client's bank transfer proof goes to the desk, who confirms the payment once the money arrives.</Mu>
        <View style={{ gap: 10 }}>
          <Button title="Take a photo" icon="camera" variant="outline" onPress={() => proof("camera")} full />
          <Button title="Choose a file (PDF or image)" icon="upload" variant="outline" onPress={() => proof("file")} full />
        </View>
      </Sheet>

      <ShareSheet visible={Boolean(share)} spec={share} onClose={() => setShare(null)} />
    </Screen>
  );
}

/** Ask for a change: dates, aircraft option, mark-up and a note; the desk answers with a revised version. */
function AskChangeSheet({
  visible,
  onClose,
  onSend,
  tripRef,
  legs
}: {
  visible: boolean;
  onClose: () => void;
  onSend: (message: string) => Promise<void>;
  tripRef: string;
  legs: { from: string; to: string; date: string }[];
}) {
  const [dates, setDates] = useState<string[]>([]);
  const [aircraft, setAircraft] = useState("");
  const [markup, setMarkup] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) {
      setDates(legs.map(() => ""));
      setAircraft("");
      setMarkup("");
      setNote("");
    }
  }, [visible, legs]);
  const message = [
    `Change request for ${tripRef}`,
    ...dates.map((d, i) => (d ? `Leg ${i + 1} (${legs[i]?.from} → ${legs[i]?.to}): move to ${dayShort(d)}` : "")).filter(Boolean),
    aircraft ? `Aircraft: ${aircraft}` : "",
    markup ? `Mark-up: ${markup} %` : "",
    note.trim() ? `Note: ${note.trim()}` : ""
  ]
    .filter(Boolean)
    .join("\n");
  const ready = message.split("\n").length > 1;
  const send = async () => {
    if (!ready || busy) return;
    setBusy(true);
    try {
      await onSend(message);
    } catch (err: any) {
      toast(err?.message || "The change could not be sent.", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} title={`Ask for a change · ${tripRef}`} onClose={onClose} footer={<GradientButton title={busy ? "Sending…" : "Send to the desk"} onPress={send} disabled={!ready || busy} busy={busy} />}>
      <Mu style={{ marginBottom: 14 }}>Any price change (services included) creates a new version: a revised agreement with a supplementary invoice or credit note.</Mu>
      {legs.map((l, i) => (
        <DateField key={i} label={`New date · leg ${i + 1} ${l.from} → ${l.to}`} value={dates[i] || ""} onChange={(v) => setDates((d) => d.map((x, j) => (j === i ? v : x)))} clearable placeholder={`Now ${dayShort(l.date)}`} />
      ))}
      <Select
        label="Aircraft"
        value={aircraft}
        onChange={setAircraft}
        placeholder="Keep the aircraft"
        options={["Keep the aircraft", "A larger category", "A smaller category", "Another aircraft of the same category"].map((x) => ({ label: x, value: x === "Keep the aircraft" ? "" : x }))}
      />
      <Field label="Mark-up % (0–12, optional)" value={markup} onChangeText={(v) => setMarkup(v.replace(/[^0-9.]/g, "").slice(0, 4))} keyboardType="decimal-pad" placeholder="Unchanged" />
      <Label>Note to the desk</Label>
      <Field value={note} onChangeText={setNote} multiline rows={3} placeholder="e.g. Move the return flight one day later" />
    </Sheet>
  );
}
