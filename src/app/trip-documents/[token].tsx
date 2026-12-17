import React, { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { dayShort, dayText, money, refText, type Ref } from "@/lib/format";
import { legInfo, type LegPerson, type LegRow } from "@/lib/legPassengers";
import { placesOf } from "@/lib/places";
import { useLoad } from "@/lib/useLoad";
import { useTheme } from "@/theme/ThemeProvider";
import { alpha, brand } from "@/theme/tokens";
import { F } from "@/theme/typography";
import { openCuratorFile, openDocumentPage, openPortalDocument } from "@/components/curator";
import { Icon } from "@/components/icons";
import { LogoMark } from "@/components/logo";
import { LiveDot, Rise } from "@/components/motion";
import { ShareSheet, type ShareSpec } from "@/components/sheets";
import { ErrorBanner, Mu, Screen, ScreenHeader, Skeleton, toast } from "@/components/ui";

interface Doc {
  label: string;
  ref: Ref | null;
  bookingId: string;
  docType?: string;
  file?: "agreement" | "certificate" | "signed_upload";
  ready: boolean;
  status?: string;
  supersededBy?: string | null;
  reason?: string;
  stage?: string;
  curatorOnly?: boolean;
}
interface TripDocs {
  token: string;
  bookingId: string;
  ref: Ref;
  title: string;
  sub: string[];
  client?: string;
  clientWhatsapp?: string;
  clientEmail?: string;
  currency: string;
  badges: { contract: "signed" | "awaiting"; open: number; missingPassports: number; cancelled: boolean };
  invoices: { number: string; label: string; amount: number; open: number; dueAt?: string; status: { text: string; tone: string } }[];
  documents: Doc[];
  legs?: { from: string; to: string; date: string }[];
  paxLegs?: { legs: LegRow[]; people: LegPerson[] };
  commission?: { amount: number; currency: string };
}

type StageKey = "quote" | "agreement" | "payment" | "before" | "after";
type Tone = "done" | "act" | "wait" | "lock";
const STAGES: { key: StageKey; label: string }[] = [
  { key: "quote", label: "1 · Quote" },
  { key: "agreement", label: "2 · Agreement" },
  { key: "payment", label: "3 · Payment" },
  { key: "before", label: "4 · Before flight" },
  { key: "after", label: "5 · After flight" }
];

/** Which stage a document belongs to (the back end's `stage` wins when it sends one). */
function stageOf(d: Doc): StageKey | "curator" {
  if (d.curatorOnly || /commission|payout/i.test(`${d.docType} ${d.label}`)) return "curator";
  const s = String(d.stage || "").toLowerCase();
  if (s === "quote" || s === "agreement" || s === "payment") return s as StageKey;
  if (s === "before-flight") return "before";
  if (s === "after-flight") return "after";
  const t = `${d.docType || ""} ${d.label} ${d.ref?.prefix || ""}`.toLowerCase();
  if (/quo|quote/.test(t)) return "quote";
  if (/agreement|certificate|signed|\bca\b/.test(t)) return "agreement";
  if (/invoice|credit|receipt|\binv\b|\bcn\b/.test(t)) return "payment";
  if (/brief|manifest|boarding|\bfb\b/.test(t)) return "before";
  return "after";
}
const baseOf = (d: Doc) => (d.ref ? `${d.ref.prefix}-${d.ref.token}` : d.label);
const versionOf = (d: Doc) => Number(String(d.ref?.suffix || "").replace(/[^\d]/g, "")) || 0;

/** 12 Trip documents: timeline by stage, older versions folded, Next banner, Curator-only documents marked. */
export default function TripDocuments() {
  const { p } = useTheme();
  const { me } = useAuth();
  const { token } = useLocalSearchParams<{ token: string }>();
  const id = decodeURIComponent(String(token || ""));
  const { data: t, error, reload, refreshing, onRefresh } = useLoad<TripDocs>(() => api.curator.trip(id), [id]);
  const [openOld, setOpenOld] = useState<string | null>(null);
  const [share, setShare] = useState<ShareSpec | null>(null);

  const view = useMemo(() => {
    if (!t) return null;
    const docs = t.documents || [];
    const curatorOnly = docs.filter((d) => stageOf(d) === "curator");
    const byStage = new Map<StageKey, { current: Doc[]; old: Doc[] }>();
    STAGES.forEach((s) => byStage.set(s.key, { current: [], old: [] }));
    const groups = new Map<string, Doc[]>();
    docs.filter((d) => stageOf(d) !== "curator").forEach((d) => {
      const k = `${stageOf(d)}|${baseOf(d)}|${d.file || d.docType || ""}`;
      groups.set(k, [...(groups.get(k) || []), d]);
    });
    groups.forEach((list, k) => {
      const stage = k.split("|")[0] as StageKey;
      const sorted = [...list].sort((a, b) => versionOf(b) - versionOf(a));
      const slot = byStage.get(stage)!;
      slot.current.push(sorted[0]);
      slot.old.push(...sorted.slice(1));
    });
    const paxReady = t.paxLegs ? t.paxLegs.legs.every((_, i) => legInfo(t.paxLegs!.legs, t.paxLegs!.people, i).issues.length === 0) : t.badges.missingPassports === 0;
    const open = (t.invoices || []).find((i) => i.open > 0);
    const tone = (k: StageKey): Tone => {
      const slot = byStage.get(k)!;
      if (k === "quote") return slot.current.length ? "done" : "lock";
      if (k === "agreement") return t.badges.contract === "signed" ? "done" : slot.current.length ? "act" : "lock";
      if (k === "payment") return open ? "act" : (t.invoices || []).length ? "done" : "lock";
      if (k === "before") return slot.current.some((d) => d.ready) && paxReady ? "done" : t.badges.contract === "signed" ? (paxReady ? "wait" : "lock") : "lock";
      return slot.current.some((d) => d.ready) ? "wait" : "lock";
    };
    return { byStage, curatorOnly, open, paxReady, tone };
  }, [t]);

  if (!t || !view)
    return (
      <Screen topInset>
        <ScreenHeader title="Documents" />
        {error ? <ErrorBanner text={error} onRetry={() => reload()} /> : <Skeleton rows={4} height={80} />}
      </Screen>
    );

  const client = t.client || t.sub?.[0] || "";
  const C: Record<Tone, string> = { done: p.green, act: p.amber, wait: p.sky, lock: p.locked };
  const ps = placesOf((t.legs || []).length ? [t.legs![0].from, ...t.legs!.map((l) => l.to)].join(" → ") : t.title);
  const routeLine = ps.length === 3 && ps[0].code === ps[2].code ? `${ps[0].code} ⇄ ${ps[1].code}` : ps.map((x) => x.code).join(" → ");
  const tripPath = `/agent/trips/${encodeURIComponent(t.token)}`;
  const invoiceFor = (d: Doc) => (t.invoices || []).find((i) => d.ref && i.number === refText(d.ref)) || (stageOf(d) === "payment" ? view.open : undefined);

  const stateOf = (d: Doc, stage: StageKey): { text: string; tone: Tone } => {
    if (!d.ready) return { text: stage === "before" ? "Unlocks when passengers are complete" : "When the desk issues it", tone: "lock" };
    if (d.status) return { text: d.status, tone: /open|due|sent/i.test(d.status) ? "act" : /signed|paid|accepted/i.test(d.status) ? "done" : "wait" };
    if (stage === "agreement") return t.badges.contract === "signed" ? { text: "Signed", tone: "done" } : { text: "Waiting for signature", tone: "act" };
    if (stage === "payment") {
      const inv = invoiceFor(d);
      return inv && inv.open > 0 ? { text: `Sent · ${money(inv.open, t.currency)} open`, tone: "act" } : { text: "Paid", tone: "done" };
    }
    if (stage === "quote") return { text: "Current version", tone: "done" };
    if (stage === "before") return view.paxReady ? { text: "Ready", tone: "done" } : { text: "Unlocks when passengers are complete", tone: "lock" };
    return { text: "Updates with each payment", tone: "wait" };
  };

  const shareDoc = (d: Doc, stage: StageKey) => {
    const inv = stage === "payment" ? invoiceFor(d) : undefined;
    const title = d.label;
    const reference = d.ref ? refText(d.ref) : "";
    const st = stateOf(d, stage);
    setShare({
      title,
      reference,
      activity: st.text,
      message: `Hello${client ? ` ${client}` : ""}, here is your ${title.toLowerCase()} for ${routeLine}${reference ? ` (${reference})` : ""}.`,
      whatsapp: t.clientWhatsapp,
      email: t.clientEmail,
      getLink: async () => {
        try {
          const r = await api.curator.documentLink(t.bookingId || t.token, { docType: d.docType, ref: reference, file: d.file });
          return r?.data?.url || null;
        } catch (err: any) {
          toast(err?.status === 404 ? "Secure links are not switched on yet. Choose PDF file to send the document." : err?.message || "No secure link.", "error");
          return null;
        }
      },
      sharePdf: async () => {
        if (d.file) await openCuratorFile(d.bookingId, d.file);
        else if ((d.docType === "quotation" || d.docType === "charter_agreement" || d.docType === "invoice" || d.docType === "flight_brief") && d.bookingId) {
          // The same document as the web portal (client price only, no mark-up)
          setShare(null);
          const invNo = inv && (inv as any).number ? String((inv as any).number) : "";
          openDocumentPage(d.bookingId, d.docType, `${title} ${reference}`.trim(), {
            share: true,
            invoice: d.docType === "invoice" && invNo ? { number: invNo, amount: Number((inv as any).amount) || 0 } : undefined
          });
        } else {
          setShare(null);
          openPortalDocument(tripPath, `${title} ${reference}`.trim());
        }
      },
      preview: (
        <View style={{ width: 230, height: 300, borderRadius: 8, backgroundColor: "#FBF8F2", padding: 16, gap: 8, shadowColor: "#000", shadowOpacity: 0.4, shadowRadius: 18, shadowOffset: { width: 0, height: 18 }, elevation: 8 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <LogoMark size={14} />
              <Text style={{ fontFamily: F.serif600, fontSize: 12, color: brand.navy }}>OrbAero</Text>
            </View>
            <Text style={{ fontSize: 7, color: "#7A6A45" }}>{reference}</Text>
          </View>
          <Text style={{ fontFamily: F.serif600, fontSize: 17, color: brand.navy, marginTop: 6 }}>{title}</Text>
          <Text style={{ fontSize: 8, color: "#4E5B72" }}>Prepared for {client || "your client"}</Text>
          <View style={{ marginTop: 6, padding: 8, borderRadius: 6, backgroundColor: brand.stone, flexDirection: "row", justifyContent: "center" }}>
            <Text style={{ fontFamily: F.sora700, fontSize: 13, color: brand.navy }}>{routeLine}</Text>
          </View>
          <View style={{ gap: 4, marginTop: 4 }}>
            <View style={{ height: 3, backgroundColor: "#E4DCCB", borderRadius: 2 }} />
            <View style={{ height: 3, backgroundColor: "#E4DCCB", borderRadius: 2 }} />
            <View style={{ height: 3, width: "70%", backgroundColor: "#E4DCCB", borderRadius: 2 }} />
          </View>
          {inv ? (
            <View style={{ marginTop: "auto", flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", borderTopWidth: 1, borderTopColor: "#D8CDB6", paddingTop: 8 }}>
              <Text style={{ fontSize: 8, letterSpacing: 0.8, textTransform: "uppercase", color: "#7A6A45" }}>Amount</Text>
              <Text style={{ fontFamily: F.sora700, fontSize: 15, color: brand.navy }}>{money(inv.amount, t.currency)}</Text>
            </View>
          ) : (
            <View style={{ marginTop: "auto" }} />
          )}
          <Text style={{ fontSize: 6, color: "#9A8F7A" }}>
            Issued to {me?.name || "you"} · {dayText(new Date().toISOString())}
          </Text>
        </View>
      )
    });
  };

  const next = view.open;
  return (
    <Screen topInset gap={14} refreshing={refreshing} onRefresh={onRefresh}>
      <ScreenHeader eyebrow={[refText(t.ref), client].filter(Boolean).join(" · ")} mono title="Documents" />

      {next ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 20, backgroundColor: alpha(p.amber, 0.16) }}>
          <LiveDot color={p.amber} size={10} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.body700, fontSize: 14, color: p.text }}>Next: invoice payment</Text>
            <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted, marginTop: 2 }}>
              {money(next.open, t.currency)} open{next.dueAt ? ` · due ${dayShort(next.dueAt)}` : ""}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              const d = (view.byStage.get("payment")?.current || [])[0];
              if (d) shareDoc(d, "payment");
              else toast("The invoice is not in the documents yet.", "error");
            }}
            accessibilityRole="button"
            style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 12, backgroundColor: p.gold, justifyContent: "center" }}
          >
            <Text style={{ fontFamily: F.body700, fontSize: 12, color: p.onGold }}>Resend</Text>
          </Pressable>
        </View>
      ) : !view.paxReady && t.badges.contract === "signed" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 20, backgroundColor: alpha(p.amber, 0.16) }}>
          <LiveDot color={p.amber} size={10} />
          <Text style={{ flex: 1, fontFamily: F.body700, fontSize: 14, color: p.text }}>Next: passenger details for the flight brief</Text>
          <Pressable onPress={() => router.push(`/trips/${encodeURIComponent(t.token)}?tab=passengers`)} accessibilityRole="button" style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 12, backgroundColor: p.gold, justifyContent: "center" }}>
            <Text style={{ fontFamily: F.body700, fontSize: 12, color: p.onGold }}>Fix</Text>
          </Pressable>
        </View>
      ) : null}

      <View>
        {STAGES.map((s, si) => {
          const slot = view.byStage.get(s.key)!;
          const tone = view.tone(s.key);
          const last = si === STAGES.length - 1;
          const docs = slot.current.length ? slot.current : [];
          return (
            <Rise key={s.key} index={si} style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ width: 22, alignItems: "center" }}>
                <View
                  style={
                    tone === "lock"
                      ? { width: 14, height: 14, borderRadius: 7, marginTop: 3, borderWidth: 2, borderColor: p.locked }
                      : { width: 14, height: 14, borderRadius: 7, marginTop: 3, backgroundColor: C[tone], borderWidth: 4, borderColor: alpha(C[tone], 0.25) }
                  }
                  accessibilityLabel={tone === "done" ? "done" : tone === "act" ? "current" : tone === "wait" ? "in progress" : "locked"}
                />
                {!last ? <View style={{ flex: 1, width: 2, marginVertical: 4, backgroundColor: tone === "lock" ? p.divider : alpha(p.green, 0.45) }} /> : null}
              </View>
              <View style={{ flex: 1, minWidth: 0, paddingBottom: 14 }}>
                <Text style={{ fontFamily: F.body600, fontSize: 11, letterSpacing: 1.3, textTransform: "uppercase", color: tone === "lock" ? p.textMuted : p.goldText, marginTop: 2, marginBottom: 6 }}>{s.label}</Text>
                {docs.length === 0 ? (
                  <View style={{ padding: 12, borderRadius: 16, backgroundColor: alpha(p.text, 0.02), borderWidth: 1, borderColor: p.border }}>
                    <Text style={{ fontFamily: F.body600, fontSize: 12, color: p.textMuted }}>
                      {s.key === "before" ? "Flight brief · unlocks when passengers are complete" : s.key === "after" ? "Balance statement · after the flight" : "Appears when this stage is reached"}
                    </Text>
                  </View>
                ) : (
                  docs.map((d, di) => {
                    const st = stateOf(d, s.key);
                    const shareable = d.ready && !d.curatorOnly;
                    return (
                      <Pressable
                        key={`${baseOf(d)}-${di}`}
                        onPress={() => shareable && shareDoc(d, s.key)}
                        disabled={!shareable}
                        accessibilityRole="button"
                        accessibilityLabel={`${d.label}, ${d.ref ? refText(d.ref) : ""}. ${st.text}${shareable ? ". Preview and share" : ""}`}
                        style={({ pressed }) => [
                          {
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 12,
                            paddingVertical: 10,
                            paddingHorizontal: 12,
                            borderRadius: 16,
                            marginBottom: 6,
                            borderWidth: 1,
                            borderColor: st.tone === "act" ? alpha(p.amber, 0.45) : p.border,
                            backgroundColor: st.tone === "lock" ? alpha(p.text, 0.02) : p.surface
                          },
                          pressed && { opacity: 0.8 }
                        ]}
                      >
                        <View style={{ width: 36, height: 44, borderRadius: 6, backgroundColor: "#F4F1EA", padding: 6, gap: 3 }}>
                          <View style={{ height: 3, width: "60%", backgroundColor: brand.navy, borderRadius: 2 }} />
                          <View style={{ height: 2, backgroundColor: "#C9C2B3", borderRadius: 2 }} />
                          <View style={{ height: 2, backgroundColor: "#C9C2B3", borderRadius: 2 }} />
                          <View style={{ height: 2, width: "70%", backgroundColor: "#C9C2B3", borderRadius: 2 }} />
                          <View style={{ position: "absolute", bottom: 5, right: 5, width: 8, height: 8, borderRadius: 4, backgroundColor: C[st.tone] }} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={{ fontFamily: F.body700, fontSize: 14, color: st.tone === "lock" ? p.textMuted : p.text }} numberOfLines={1}>
                            {d.label}
                          </Text>
                          {d.ref ? <Text style={{ fontFamily: F.mono500, fontSize: 11, color: p.textMuted, marginTop: 2 }}>{refText(d.ref)}</Text> : null}
                          <Text style={{ fontFamily: F.body600, fontSize: 12, color: C[st.tone], marginTop: 4 }}>{st.text}</Text>
                        </View>
                        {shareable ? (
                          <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: p.surface2, alignItems: "center", justifyContent: "center" }}>
                            <Icon name="share" size={16} color={p.gold} strokeWidth={2} />
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  })
                )}
                {slot.old.length ? (
                  <Pressable
                    onPress={() => setOpenOld(openOld === s.key ? null : s.key)}
                    accessibilityRole="button"
                    style={{ alignSelf: "flex-start", marginTop: 4, minHeight: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1, borderColor: p.divider, justifyContent: "center" }}
                  >
                    <Text style={{ fontFamily: F.body600, fontSize: 12, color: p.textMuted }}>
                      {openOld === s.key ? "Hide earlier versions" : `${slot.old.length} earlier version${slot.old.length === 1 ? "" : "s"}`}
                    </Text>
                  </Pressable>
                ) : null}
                {openOld === s.key ? (
                  <View style={{ gap: 4, marginTop: 6 }}>
                    {slot.old.map((o, oi) => (
                      <View key={oi} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: alpha(p.text, 0.03) }}>
                        <Text style={{ fontFamily: F.mono500, fontSize: 12, color: p.textMuted, textDecorationLine: "line-through" }}>{o.ref ? refText(o.ref) : o.label}</Text>
                        <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }}>{o.reason || "replaced"}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            </Rise>
          );
        })}
      </View>

      <Pressable
        onPress={() => router.push("/earnings")}
        accessibilityRole="button"
        accessibilityLabel="Only for you: commission statement. Cannot be shared"
        style={{ borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: p.surface, flexDirection: "row", alignItems: "center", gap: 10 }}
      >
        <Icon name="lock" size={18} color={p.sky} />
        <Text style={{ flex: 1, fontFamily: F.body500, fontSize: 12, color: p.text }}>Only for you: commission statement</Text>
        <Text style={{ fontFamily: F.mono500, fontSize: 11, color: p.textMuted }}>
          {view.curatorOnly[0]?.ref ? refText(view.curatorOnly[0].ref) : t.commission ? money(t.commission.amount, t.commission.currency) : ""}
        </Text>
      </Pressable>
      <Mu>Documents appear when their stage is reached. A new version replaces the old one; downloads carry your name and the date.</Mu>

      <ShareSheet visible={Boolean(share)} spec={share} onClose={() => setShare(null)} />
    </Screen>
  );
}
