import React, { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { api } from "@/lib/api";
import { emit } from "@/lib/events";
import { dayShort, money, plural, refText, stamp, type Ref } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { useTheme } from "@/theme/ThemeProvider";
import { alpha } from "@/theme/tokens";
import { F, type as TY } from "@/theme/typography";
import { ConfirmQuoteButton, UploadSignedSheet, openCuratorFile, openPortalDocument } from "@/components/curator";
import { Icon } from "@/components/icons";
import { DeskSourcing, QuoteJourney, RouteCodes } from "@/components/requestCards";
import { Rise } from "@/components/motion";
import { Button, DateField, ErrorBanner, Field, GradientButton, IconButton, Label, Mu, PillButton, Screen, ScreenHeader, Select, Sheet, Skeleton, StatusChip, toast, type StatusKind } from "@/components/ui";

interface RequestDetail {
  id: string;
  ref: Ref;
  status: string;
  statusLabel: string;
  createdAt: string;
  client: string;
  clientId?: string;
  owner: string;
  clientEmail: string;
  tripType: string;
  route: string;
  legs: { n: number; from: string; to: string; date: string; time: string; flex?: string; aircraft: { categoryLabel?: string; category?: string; categoryRule?: string; model?: string; why?: string } | null }[];
  pax: number;
  luggage: string;
  pets: { name?: string; species?: string; breed?: string; weightKg?: number; travels?: string }[];
  weapons?: { type?: string; count?: number }[];
  services: string[];
  notes: string;
  marginPct?: number;
  tokensUsed: number;
  threadKey?: string;
  options?: { category?: string; categoryLabel?: string; categoryRule?: string; model?: string }[];
  /** Every option the Curator asked for (A–D) as the server sends them */
  optionCategories?: { key?: string; label?: string; categoryRule?: string; model?: string }[];
  optionsWanted?: number;
  quotes: { ref: Ref; href: string; price: number; currency: string; at: string; booked: boolean; validUntil?: string }[];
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
  documents?: {
    label: string;
    ref: Ref | null;
    bookingId: string;
    quoteId?: string;
    tripToken?: string | null;
    fileOwner?: string;
    docType?: string;
    file?: "signed_upload" | "agreement" | "certificate";
    at?: string;
  }[];
}

const appHref = (h?: string) => {
  const m = String(h || "").match(/^\/agent\/(quotes|trips|requests)\/([^/?#]+)/);
  return m ? `/${m[1]}/${m[2]}` : "";
};
const catLabel = (c?: string) => (c === "Heavy" ? "Large" : c || "");
const FREE_REVISIONS = 2;

/** Request detail (built like screen 04): header, next step, route and aircraft, details, quotes, documents, desk. */
export default function RequestDetailScreen() {
  const { p } = useTheme();
  const { id: raw } = useLocalSearchParams<{ id: string }>();
  const id = decodeURIComponent(String(raw || ""));
  const { data: r, error, reload, refreshing, onRefresh } = useLoad<RequestDetail>(() => api.curator.requestDetail(id), [id], { pollMs: 30000 });
  const [uploadOpen, setUploadOpen] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);
  const [older, setOlder] = useState(false);
  const announced = useRef("");
  useEffect(() => {
    if (!r || announced.current === id) return;
    announced.current = id;
    emit("messages-changed");
  }, [r, id]);

  if (!r)
    return (
      <Screen topInset>
        <ScreenHeader title="Request" />
        {error ? <ErrorBanner text={error} onRetry={() => reload()} /> : <Skeleton rows={3} height={140} />}
      </Screen>
    );

  const deal = r.deal;
  const quotes = [...r.quotes].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  const current = quotes[0];
  const revisions = Math.max(0, r.quotes.length - 1);
  const thread = r.threadKey || r.id;
  const status: { label: string; kind: StatusKind } =
    deal?.state === "booked"
      ? { label: "Booked", kind: "booked" }
      : deal?.state === "agreement_sent"
        ? { label: "Agreement ready", kind: "action" }
        : deal?.state === "signed_uploaded"
          ? { label: "Signed · desk confirming", kind: "waiting" }
          : deal?.state === "confirmed"
            ? { label: "Availability check", kind: "waiting" }
            : deal?.state === "quoted"
              ? deal.expired
                ? { label: "Expired", kind: "locked" }
                : { label: "Quote ready", kind: "quote" }
              : r.status === "declined"
                ? { label: r.statusLabel || "Closed", kind: "locked" }
                : { label: r.statusLabel || "Waiting for quote", kind: "waiting" };
  // Every option requested (A, B, C…), at every stage of the trip; the first leg's aircraft only for older requests
  const options =
    r.options && r.options.length
      ? r.options
      : r.optionCategories && r.optionCategories.length
        ? r.optionCategories.map((o) => ({ category: o.key, categoryLabel: o.label, categoryRule: o.categoryRule, model: o.model }))
        : r.legs[0]?.aircraft
          ? [r.legs[0].aircraft]
          : [];

  const requestAgain = () =>
    router.push({
      pathname: "/requests/new",
      params: { legs: JSON.stringify(r.legs.map((l) => ({ from: l.from, to: l.to, date: "", time: l.time || "" }))), pax: String(r.pax || ""), ...(r.clientId ? { client: r.clientId } : {}) }
    });

  /* Next step: what happens now and the one action that moves it on */
  const next = (() => {
    if (!deal)
      return { title: "The desk is sourcing aircraft", text: "Your request is with the desk. The quote shows here as soon as it lands.", action: null as React.ReactNode, sourcing: true };
    if (deal.state === "booked")
      return {
        title: `Booked${deal.tripRef ? ` as ${refText(deal.tripRef)}` : ""}`,
        text: "The request is now a trip, and the invoice is issued.",
        action: deal.tripHref ? <GradientButton title="Open trip folio" icon="arrow" compact onPress={() => router.push((appHref(deal.tripHref) || "/trips") as Href)} /> : null
      };
    if (deal.state === "quoted")
      return deal.expired
        ? { title: `Quote ${refText(deal.quoteRef)} has expired`, text: "Ask for a change or start a new request.", action: <Button title="Request again" variant="outline" onPress={requestAgain} full /> }
        : {
            title: "Quote ready: review with your client",
            text: "If your client accepts, the desk confirms the aircraft with the operator and the agreement follows.",
            action: deal.quoteId ? <ConfirmQuoteButton quoteId={deal.quoteId} refLabel={refText(deal.quoteRef)} onDone={() => reload("silent")} /> : null
          };
    if (deal.state === "confirmed")
      return { title: "Availability check", text: `Your client accepted ${refText(deal.quoteRef)}. The desk is confirming the aircraft with the operator; the charter agreement follows.`, action: null };
    if (deal.state === "agreement_sent")
      return {
        title: `Agreement ready · ${refText(deal.agreementRef)}`,
        text: "Send your client the sign link, or upload the copy they signed.",
        action: (
          <View style={{ gap: 8 }}>
            {deal.quoteId ? <GradientButton title="Send sign link" compact onPress={() => router.push(`/quotes/${encodeURIComponent(deal.quoteId!)}`)} /> : null}
            <View style={{ flexDirection: "row", gap: 8 }}>
              {deal.quoteId ? <Button title="Open agreement" variant="outline" icon="doc" onPress={() => router.push(`/quotes/${encodeURIComponent(deal.quoteId!)}`)} style={{ flex: 1 }} /> : null}
              <Button title="Upload signed copy" variant="outline" icon="upload" onPress={() => setUploadOpen(true)} style={{ flex: 1 }} />
            </View>
          </View>
        )
      };
    return {
      title: "Signed · the desk is confirming",
      text: `Signed ${refText(deal.agreementRef)} is with the desk. They confirm it, then the request becomes a trip.`,
      action: deal.quoteId ? <PillButton title="View signed copy" onPress={() => openCuratorFile(String(deal.quoteId), "signed_upload")} style={{ alignSelf: "flex-start" }} /> : null
    };
  })();

  /* Documents open in the app: the quote and the agreement on the quote screen, stored files in the share sheet */
  const openDocument = (d: NonNullable<RequestDetail["documents"]>[number]) => {
    if (d.file) return openCuratorFile(d.fileOwner || d.bookingId, d.file);
    if (d.tripToken) return router.push(`/trips/${encodeURIComponent(d.tripToken)}`);
    const qid = d.quoteId || d.bookingId || deal?.quoteId;
    if (qid) return router.push(`/quotes/${encodeURIComponent(qid)}`);
    // Older server without a quote id on the document: the web document viewer
    openPortalDocument(deal?.quoteId ? `/agent/quotes/${encodeURIComponent(deal.quoteId)}` : `/agent/requests/${encodeURIComponent(r.id)}`, d.label);
  };

  const section = (title: string, children: React.ReactNode, index: number) => (
    <Rise index={index}>
      <View style={{ borderRadius: 22, backgroundColor: p.surface, padding: 16, gap: 10, borderWidth: 1, borderColor: p.border }}>
        <Text style={[TY.section, { color: p.text }]}>{title}</Text>
        {children}
      </View>
    </Rise>
  );
  const kv = (k: string, v: string) => (
    <View key={k} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 6, borderTopWidth: 1, borderTopColor: p.border }}>
      <Text style={{ fontFamily: F.body500, fontSize: 13, color: p.textMuted }}>{k}</Text>
      <Text style={{ fontFamily: F.body600, fontSize: 13, color: p.text, flexShrink: 1, textAlign: "right" }}>{v}</Text>
    </View>
  );

  return (
    <Screen topInset gap={16} refreshing={refreshing} onRefresh={onRefresh}>
      <ScreenHeader
        eyebrow={refText(r.ref)}
        mono
        title={r.client}
        right={<IconButton icon="message" label="Message the desk" color={p.gold} onPress={() => router.push(`/conversation/${encodeURIComponent(thread)}`)} />}
      />

      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Text style={{ fontFamily: F.mono500, fontSize: 12, color: p.textMuted, flexShrink: 1 }}>
            {[`sent ${stamp(r.createdAt)}`, plural(r.tokensUsed, "token")].join(" · ")}
          </Text>
          <StatusChip kind={status.kind}>{status.label}</StatusChip>
        </View>
        <RouteCodes route={r.route} />
        <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }}>
          {[r.owner && r.owner !== r.client ? r.owner : "", `${r.pax} pax`].filter(Boolean).join(" · ")}
        </Text>
      </View>

      <Rise>
        <View style={{ borderRadius: 22, padding: 16, gap: 10, backgroundColor: status.kind === "action" ? alpha(p.amber, 0.12) : p.surface, borderWidth: 1, borderColor: status.kind === "action" ? alpha(p.amber, 0.35) : p.border }}>
          <Text style={[TY.label, { color: p.textMuted }]}>Next step</Text>
          <Text style={{ fontFamily: F.sora600, fontSize: 16, color: p.text }}>{next.title}</Text>
          <Text style={{ fontFamily: F.body500, fontSize: 13, color: p.textMuted }}>{next.text}</Text>
          {(next as any).sourcing ? <DeskSourcing /> : null}
          {next.action}
        </View>
      </Rise>

      {section(
        "Route and aircraft",
        <>
          {r.legs.map((l) => (
            <View key={l.n} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: p.border }}>
              <Text style={{ fontFamily: F.body700, fontSize: 14, color: p.text }}>
                Leg {l.n} · {l.from} → {l.to}
              </Text>
              <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted, marginTop: 2 }}>
                {dayShort(l.date)}
                {l.time ? ` · ${l.time} LT` : ""}
                {l.flex && l.flex !== "Fixed" ? ` · ${l.flex}` : ""}
              </Text>
            </View>
          ))}
          {options.map((o, i) => (
            <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: p.border }}>
              <View style={{ width: 26, height: 26, borderRadius: 8, backgroundColor: p.surface2, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontFamily: F.sora700, fontSize: 12, color: p.goldText }}>{"ABCD"[i]}</Text>
              </View>
              <Text style={{ flex: 1, fontFamily: F.body600, fontSize: 13, color: p.text }}>
                {catLabel(o?.categoryLabel || o?.category) || "Any aircraft"}
                {o?.categoryRule === "exact" ? " only" : o?.category || o?.categoryLabel ? " or larger" : ""}
                {o?.model ? ` · ${o.model}` : ""}
              </Text>
            </View>
          ))}
        </>,
        1
      )}

      {section(
        "Passengers, luggage and services",
        <>
          {kv("Passengers", String(r.pax))}
          {kv("Luggage", r.luggage || "—")}
          {kv("Pets", r.pets.length ? r.pets.map((x) => [x.species, x.breed, x.travels].filter(Boolean).join(" · ")).join("; ") : "None")}
          {kv("Weapons", r.weapons && r.weapons.length ? r.weapons.map((w) => `${w.count || 1} × ${w.type}`).join("; ") : "None")}
          {kv("Services", r.services.length ? r.services.join(", ") : "None")}
          {kv("Your mark-up", r.marginPct != null ? `${r.marginPct} %` : "—")}
          {kv("Note to the desk", r.notes || "—")}
        </>,
        2
      )}

      {section(
        "Quotes from this request",
        quotes.length === 0 ? (
          <Mu>No quote yet. It shows here as soon as the desk completes it.</Mu>
        ) : (
          <>
            {quotes.length > 1 ? (
              <QuoteJourney versions={[...quotes].reverse().map((q) => ({ v: String(q.ref.suffix || "").replace(/^-/, "") || "001", amount: q.price }))} currency={current.currency} />
            ) : null}
            {[current, ...(older ? quotes.slice(1) : [])].map((q, i) => (
              <Pressable
                key={refText(q.ref)}
                onPress={() => {
                  const h = appHref(q.href);
                  if (h) router.push(h as Href);
                }}
                accessibilityRole="button"
                style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 16, backgroundColor: i === 0 ? p.background : "transparent", opacity: i === 0 ? 1 : 0.7 }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: F.mono500, fontSize: 12, color: p.textMuted, textDecorationLine: i === 0 ? "none" : "line-through" }}>{refText(q.ref)}</Text>
                  <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted }}>
                    {stamp(q.at)}
                    {q.validUntil && i === 0 ? ` · valid until ${dayShort(q.validUntil)}` : ""}
                  </Text>
                </View>
                {q.booked ? <StatusChip kind="booked">Booked</StatusChip> : null}
                <Text style={{ fontFamily: F.mono700, fontSize: 15, color: i === 0 ? p.goldText : p.textMuted }}>{money(q.price, q.currency)}</Text>
                <Icon name="chevron" size={16} color={p.textMuted} />
              </Pressable>
            ))}
            {quotes.length > 1 ? <PillButton title={older ? "Hide older versions" : `${plural(quotes.length - 1, "older version")}`} tone="muted" onPress={() => setOlder(!older)} style={{ alignSelf: "flex-start" }} /> : null}
            {deal?.state === "quoted" && !deal.expired ? (
              <View style={{ gap: 8, marginTop: 4 }}>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Button title="Ask for a change" variant="outline" onPress={() => setChangeOpen(true)} style={{ flex: 1 }} />
                  {deal.quoteId ? <Button title="Open quote" variant="outline" onPress={() => router.push(`/quotes/${encodeURIComponent(deal.quoteId!)}`)} style={{ flex: 1 }} /> : null}
                </View>
                <Mu>
                  Let it expire: no action needed, the quote expires on its own. {revisions >= FREE_REVISIONS ? "Both free revisions are used; a further change starts a new request." : `${FREE_REVISIONS - revisions} free revision${FREE_REVISIONS - revisions === 1 ? "" : "s"} left before signing.`}
                </Mu>
              </View>
            ) : null}
          </>
        ),
        3
      )}

      {section(
        "Documents",
        !r.documents || r.documents.length === 0 ? (
          <Mu>Documents appear here when the desk issues them.</Mu>
        ) : (
          r.documents.map((d, i) => (
            <Pressable
              key={`doc-${i}`}
              onPress={() => openDocument(d)}
              accessibilityRole="button"
              style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: p.border }}
            >
              <Icon name="doc" size={18} color={p.sky} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: F.body600, fontSize: 13, color: p.text }}>{d.label}</Text>
                <Text style={{ fontFamily: F.mono500, fontSize: 11, color: p.textMuted }}>
                  {d.ref ? refText(d.ref) : ""}
                  {d.at ? ` · ${stamp(d.at)}` : ""}
                </Text>
              </View>
              <Icon name="chevron" size={16} color={p.textMuted} />
            </Pressable>
          ))
        ),
        4
      )}

      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable onPress={() => router.push(`/conversation/${encodeURIComponent(thread)}`)} accessibilityRole="button" style={{ flex: 1, minHeight: 52, borderRadius: 16, backgroundColor: p.surface2, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
          <Icon name="message" size={18} color={p.gold} />
          <Text style={{ fontFamily: F.body700, fontSize: 14, color: p.text }}>Message the desk</Text>
        </Pressable>
        <Button title="Request again" variant="outline" onPress={requestAgain} style={{ flex: 1, minHeight: 52 }} />
      </View>

      <UploadSignedSheet
        visible={uploadOpen}
        target={{ requestId: r.id }}
        refLabel={refText(deal?.agreementRef)}
        defaultSigner={r.owner || r.client}
        onClose={() => setUploadOpen(false)}
        onDone={() => reload("silent")}
      />
      <QuoteChangeSheet
        visible={changeOpen}
        onClose={() => setChangeOpen(false)}
        quoteId={deal?.quoteId || ""}
        quoteRef={refText(deal?.quoteRef)}
        legs={r.legs}
        optionsCount={Math.max(1, options.length)}
        markup={r.marginPct}
        revisionsUsed={revisions}
        onNewRequest={requestAgain}
        onDone={() => reload("silent")}
      />
    </Screen>
  );
}

/** Ask for a change on a quote: dates, aircraft option, mark-up and a note. Two revisions are free before signing. */
function QuoteChangeSheet({
  visible,
  onClose,
  quoteId,
  quoteRef,
  legs,
  optionsCount,
  markup,
  revisionsUsed,
  onNewRequest,
  onDone
}: {
  visible: boolean;
  onClose: () => void;
  quoteId: string;
  quoteRef: string;
  legs: { n: number; from: string; to: string; date: string }[];
  optionsCount: number;
  markup?: number;
  revisionsUsed: number;
  onNewRequest: () => void;
  onDone: () => void;
}) {
  const { p } = useTheme();
  const [dates, setDates] = useState<string[]>([]);
  const [option, setOption] = useState("");
  const [mk, setMk] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) {
      setDates(legs.map(() => ""));
      setOption("");
      setMk("");
      setNote("");
    }
  }, [visible, legs]);
  const overLimit = revisionsUsed >= FREE_REVISIONS;
  const message = [
    `Change request for ${quoteRef}`,
    ...dates.map((d, i) => (d ? `Leg ${legs[i]?.n} (${legs[i]?.from} → ${legs[i]?.to}): move to ${dayShort(d)}` : "")).filter(Boolean),
    option ? `Aircraft: ${option}` : "",
    mk ? `Mark-up: ${mk} %` : "",
    note.trim() ? `Note: ${note.trim()}` : ""
  ]
    .filter(Boolean)
    .join("\n");
  const ready = message.split("\n").length > 1;
  const send = async () => {
    if (!ready || busy || !quoteId) return;
    if (mk && (Number(mk) < 0 || Number(mk) > 12)) return toast("Your mark-up can be at most 12 %.", "error");
    setBusy(true);
    try {
      await api.curator.askChange(quoteId, message);
      toast("Change sent. The desk answers with a revised quote.");
      onDone();
      onClose();
    } catch (err: any) {
      toast(err?.message || "The change could not be sent.", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      visible={visible}
      title={`Ask for a change · ${quoteRef}`}
      onClose={onClose}
      footer={
        overLimit ? (
          <GradientButton title="Start a new request" onPress={() => (onClose(), onNewRequest())} />
        ) : (
          <GradientButton title={busy ? "Sending…" : "Send to the desk"} onPress={send} disabled={!ready || busy} busy={busy} />
        )
      }
    >
      {overLimit ? (
        <View style={{ padding: 14, borderRadius: 16, backgroundColor: alpha(p.amber, 0.14), marginBottom: 12 }}>
          <Text style={{ fontFamily: F.body600, fontSize: 13, color: p.text }}>
            The two free revisions are used. A third change starts a new request, and tokens apply (1 per leg).
          </Text>
        </View>
      ) : (
        <>
          <Mu style={{ marginBottom: 14 }}>
            {`${FREE_REVISIONS - revisionsUsed} of ${FREE_REVISIONS} free revisions left before signing. The desk answers with a revised quote.`}
          </Mu>
          {legs.map((l, i) => (
            <DateField key={l.n} label={`New date · leg ${l.n} ${l.from} → ${l.to}`} value={dates[i] || ""} onChange={(v) => setDates((d) => d.map((x, j) => (j === i ? v : x)))} clearable placeholder={`Now ${dayShort(l.date)}`} />
          ))}
          <Select
            label="Aircraft option"
            value={option}
            onChange={setOption}
            placeholder="Keep the options"
            options={[
              { label: "Keep the options", value: "" },
              ...Array.from({ length: optionsCount }, (_, i) => ({ label: `Go with option ${"ABCD"[i]}`, value: `Go with option ${"ABCD"[i]}` })),
              { label: "A larger category", value: "A larger category" },
              { label: "A smaller category", value: "A smaller category" }
            ]}
          />
          <Field label={`Mark-up % (now ${markup ?? "—"} %)`} value={mk} onChangeText={(v) => setMk(v.replace(/[^0-9.]/g, "").slice(0, 4))} keyboardType="decimal-pad" placeholder="Unchanged" />
          <Label>Note to the desk</Label>
          <Field value={note} onChangeText={setNote} multiline rows={3} placeholder="e.g. Return one day later" />
        </>
      )}
    </Sheet>
  );
}
