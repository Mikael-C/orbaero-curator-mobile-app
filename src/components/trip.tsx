/** Curator trip page pieces: passengers per leg, the client trip page, and asking the desk to cancel. */
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import { api, type ClientLinkState } from "@/lib/api";
import { webLink } from "@/lib/config";
import { CANCEL_REASONS, dayShort, dayText, joinName, money, nameOk, type NameParts } from "@/lib/format";
import { PAX_FIELDS, legInfo, missingOf, whenLabel, type LegPerson, type LegRow } from "@/lib/legPassengers";
import { Actions, Avatar, Button, Card, Checkbox, Chip, DateField, Field, GradientButton, Label, LinkText, Mu, Notice, Pill, PillButton, Row, Select, Sheet, StatusChip, Switch, T, confirm, toast } from "./ui";
import { takePhoto, type PickedFile } from "@/lib/files";
import { F } from "@/theme/typography";
import { useTheme } from "@/theme/ThemeProvider";
import { LinearGradient } from "expo-linear-gradient";
import { NationalityField } from "./fields";
import { C } from "./theme";

/* ───────────── passengers per leg ───────────── */

/** A passport photo sent from the app and where the desk stands with it. */
export interface PassportScanInfo {
  id: string;
  personKey: string;
  personName: string;
  fileName?: string;
  status: "new" | "verified" | "rejected" | "sending";
  note?: string;
  createdAt: string;
  /** The photo just taken, kept on the phone until the list reloads */
  localUri?: string;
}

const scanLine = (sc: PassportScanInfo) =>
  sc.status === "sending"
    ? "Passport photo sending…"
    : sc.status === "verified"
      ? "Passport photo checked by the desk"
      : sc.status === "rejected"
        ? `Passport photo not usable${sc.note ? ` · ${sc.note}` : ""} · scan again`
        : "Passport photo sent · the desk is reading it";
const scanColor = (sc: PassportScanInfo) => (sc.status === "verified" ? C.green : sc.status === "rejected" ? C.red : C.blue);

const dot = (sev: string) => ({ ok: "#5d9a6c", warn: "#d9a23a", bad: "#c9473e", flown: "#aab1b8" })[sev] || "#aab1b8";

export function LegPassengersPanel({
  legs,
  people: initial,
  canEdit,
  isCancelled = false,
  onSave,
  onScan,
  scans = [],
  loadScanImage
}: {
  legs: LegRow[];
  people: LegPerson[];
  canEdit: boolean;
  isCancelled?: boolean;
  onSave: (people: LegPerson[], what: string) => Promise<void>;
  /** Sends a passport photo for the person (or a new passenger when null); the desk verifies it. */
  onScan?: (personKey: string | null, photo: PickedFile) => Promise<void>;
  /** Passport photos already sent for this trip (newest first) */
  scans?: PassportScanInfo[];
  /** Loads a sent photo so the Curator can look at it */
  loadScanImage?: (scan: PassportScanInfo) => Promise<string>;
}) {
  const [people, setPeople] = useState<LegPerson[]>(initial);
  const [open, setOpen] = useState<string | null>(null);
  const [newName, setNewName] = useState<NameParts>({ first: "", middle: "", last: "" });
  const [saving, setSaving] = useState(false);
  const [addError, setAddError] = useState("");
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<{ scan: PassportScanInfo; uri: string | null; error?: string } | null>(null);
  useEffect(() => setPeople(initial), [initial]);
  const latestScan = (key: string) => scans.find((x) => x.personKey === key) || null;
  // Photos sent for a passenger not named yet (or one no longer on the trip)
  const looseScans = scans.filter((x) => !x.personKey || !people.some((pp) => pp.key === x.personKey));
  const viewScan = async (sc: PassportScanInfo) => {
    if (sc.localUri) return setViewing({ scan: sc, uri: sc.localUri });
    if (!loadScanImage) return;
    setViewing({ scan: sc, uri: null });
    try {
      const uri = await loadScanImage(sc);
      setViewing((v) => (v && v.scan.id === sc.id ? { scan: sc, uri } : v));
    } catch (err: any) {
      setViewing((v) => (v && v.scan.id === sc.id ? { scan: sc, uri: null, error: err?.message || "The photo could not be opened." } : v));
    }
  };
  const scan = async (personKey: string | null) => {
    if (!onScan) return;
    try {
      const photo = await takePhoto({ maxBytes: 5 * 1024 * 1024, name: "passport" });
      if (!photo) return;
      setSaving(true);
      await onScan(personKey, photo);
    } catch (err: any) {
      toast(err?.message || "The passport photo could not be sent.", "error");
    } finally {
      setSaving(false);
    }
  };
  const infos = useMemo(() => legs.map((_, i) => legInfo(legs, people, i)), [legs, people]);

  const commit = async (next: LegPerson[], what: string) => {
    const prev = people;
    setPeople(next);
    setSaving(true);
    try {
      await onSave(next, what);
    } catch {
      setPeople(prev);
    } finally {
      setSaving(false);
    }
  };
  const toggle = (key: string, li: number) => {
    const p = people.find((x) => x.key === key);
    if (!p) return;
    const on = !p.legs[li];
    commit(
      people.map((x) => (x.key === key ? { ...x, legs: x.legs.map((v, j) => (j === li ? on : v)) } : x)),
      `${p.name || "Passenger"} ${on ? "added to" : "removed from"} leg ${li + 1}`
    );
  };
  const setField = (key: string, field: keyof LegPerson, value: string) => {
    const p = people.find((x) => x.key === key);
    if (!p || String(p[field] || "") === value.trim()) return;
    const label = PAX_FIELDS.find(([k]) => k === field)?.[1] || String(field);
    commit(
      people.map((x) => (x.key === key ? { ...x, [field]: value.trim() } : x)),
      `${p.name || "Passenger"} · ${label} updated`
    );
  };
  const add = () => {
    if (!nameOk(newName) || saving) return;
    const name = joinName(newName);
    if (people.some((p) => p.name.trim().toLowerCase() === name.toLowerCase())) {
      setAddError(`${name} is already on this trip.`);
      return;
    }
    const key = `new-${Date.now().toString(36)}`;
    // A new passenger starts on every leg that still has an unnamed seat
    const legsFlags = legs.map((_, i) => infos[i].unnamed > 0);
    setNewName({ first: "", middle: "", last: "" });
    setAddError("");
    commit([...people, { key, name, dob: "", nationality: "", passport: "", expiry: "", legs: legsFlags }], `${name} added to the trip`);
  };
  const editing = people.find((p) => p.key === open) || null;
  const unnamed = infos.map((x) => x.unnamed);

  const nextNumber = people.length + 1;
  const sevColor = (sev: string) => (sev === "bad" ? C.red : sev === "warn" ? C.amber : C.mute);
  const legsOf = (pp: LegPerson) => legs.map((_, i) => (pp.legs[i] ? `L${i + 1}` : "")).filter(Boolean).join(" · ") || "No leg";
  const worst = (pp: LegPerson) => {
    const sevs = legs.map((_, i) => (pp.legs[i] ? infos[i].sev : "ok"));
    return sevs.includes("bad") ? "bad" : sevs.includes("warn") ? "warn" : "ok";
  };

  return (
    <View style={{ gap: 10 }}>
      {people.length === 0 ? <Mu>No passengers named yet.</Mu> : null}
      {people.map((pp) => {
        const m = missingOf(pp);
        return (
          <Pressable
            key={pp.key}
            onPress={() => canEdit && setOpen(pp.key)}
            disabled={!canEdit}
            accessibilityRole="button"
            accessibilityLabel={`${pp.name || "Passenger"}. ${m.length ? `Missing ${m.join(", ")}` : "Details complete"}. Flies ${legsOf(pp)}`}
            style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 20, backgroundColor: C.card }, pressed && { opacity: 0.8 }]}
          >
            <Avatar name={pp.name || "?"} size={40} tone="sky" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T bold numberOfLines={1}>
                {pp.name || "No name"}
              </T>
              {isCancelled ? null : m.length ? (
                <Text style={{ color: sevColor(worst(pp)), fontSize: 12, marginTop: 2, fontFamily: F.body500 }} numberOfLines={2}>
                  {m.join(", ")}
                </Text>
              ) : (
                <Text style={{ color: C.green, fontSize: 12, marginTop: 2, fontFamily: F.body600 }}>Details complete</Text>
              )}
              {(() => {
                const sc = latestScan(pp.key);
                if (!sc || isCancelled) return null;
                return (
                  <Text onPress={() => viewScan(sc)} style={{ color: scanColor(sc), fontSize: 12, marginTop: 3, fontFamily: F.body600 }} numberOfLines={2}>
                    {scanLine(sc)} · view
                  </Text>
                );
              })()}
            </View>
            <Text style={{ fontFamily: F.body500, fontSize: 11, color: C.mute }}>{legsOf(pp)}</Text>
          </Pressable>
        );
      })}
      {looseScans.length && !isCancelled ? (
        <View style={{ padding: 14, borderRadius: 20, backgroundColor: C.card, gap: 8 }}>
          <T bold>Passport photos sent</T>
          {looseScans.map((sc) => (
            <Pressable
              key={sc.id}
              onPress={() => viewScan(sc)}
              accessibilityRole="button"
              accessibilityLabel={`${sc.personName || "New passenger"}. ${scanLine(sc)}. View photo`}
              style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 }}
            >
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: scanColor(sc) }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: F.body600, fontSize: 13, color: C.ink }}>{sc.personName || "New passenger"}</Text>
                <Text style={{ fontFamily: F.body500, fontSize: 12, color: scanColor(sc) }} numberOfLines={2}>
                  {scanLine(sc)}
                  {sc.createdAt ? ` · ${dayShort(sc.createdAt)}` : ""}
                </Text>
              </View>
              <Text style={{ fontFamily: F.body700, fontSize: 12, color: C.gold }}>View</Text>
            </Pressable>
          ))}
          <Mu>The desk reads each photo and fills in the passenger's details; they show on the passenger here once done.</Mu>
        </View>
      ) : null}
      {unnamed.some(Boolean) && canEdit ? (
        <Pressable
          onPress={() => setAdding(true)}
          accessibilityRole="button"
          style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, minHeight: 68, borderRadius: 20, borderWidth: 1.5, borderStyle: "dashed", borderColor: C.gold }}
        >
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.goldTint, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: C.gold, fontSize: 20, fontFamily: F.body600 }}>+</Text>
          </View>
          <Text style={{ flex: 1, fontFamily: F.body600, fontSize: 14, color: C.ink }}>Name passenger {nextNumber}</Text>
          {onScan ? <PillButton title="Scan passport" tone="sky" onPress={() => scan(null)} /> : null}
        </Pressable>
      ) : canEdit ? (
        <Button title="Add a passenger" variant="outline" icon="plus" onPress={() => setAdding(true)} />
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {legs.map((l, i) => {
          const t = people.filter((pp) => pp.legs[i]).length;
          return (
            <StatusChip key={l.index} kind={t > l.pax ? "danger" : t < l.pax ? (infos[i].sev === "bad" ? "danger" : "action") : "done"}>
              {`L${i + 1} ${t} of ${l.pax} named`}
            </StatusChip>
          );
        })}
      </View>
      <Mu>{saving ? "Saving…" : "Names and ticks are logged without a new version. Seat counts change in a revision. Details are due 48 h before each leg."}</Mu>

      <Sheet
        visible={adding}
        title={`Name passenger ${nextNumber}`}
        onClose={() => setAdding(false)}
        footer={<GradientButton title={saving ? "Saving…" : "Add passenger"} onPress={() => (add(), setAdding(false))} disabled={!nameOk(newName) || saving} />}
      >
        {onScan ? <Button title="Scan passport with the camera" icon="camera" variant="outline" onPress={() => (setAdding(false), scan(null))} full style={{ marginBottom: 14 }} /> : null}
        <Field label="First name" value={newName.first} onChangeText={(v) => (setNewName((n) => ({ ...n, first: v })), setAddError(""))} autoCapitalize="words" />
        <Field label="Middle name (optional)" value={newName.middle} onChangeText={(v) => setNewName((n) => ({ ...n, middle: v }))} autoCapitalize="words" />
        <Field label="Last name" value={newName.last} onChangeText={(v) => (setNewName((n) => ({ ...n, last: v })), setAddError(""))} autoCapitalize="words" />
        {addError ? <Text style={{ color: C.red, fontFamily: F.body500 }}>{addError}</Text> : <Mu>The passenger is ticked on every leg that still has an unnamed seat; change the legs in their details.</Mu>}
      </Sheet>

      <Sheet visible={Boolean(viewing)} title={viewing ? `Passport · ${viewing.scan.personName || "new passenger"}` : "Passport"} onClose={() => setViewing(null)}>
        {viewing ? (
          <View style={{ gap: 12 }}>
            <View style={{ height: 260, borderRadius: 16, backgroundColor: C.greyTint, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
              {viewing.uri && !/^data:application\/pdf/i.test(viewing.uri) ? (
                <Image source={{ uri: viewing.uri }} style={{ width: "100%", height: "100%" }} resizeMode="contain" accessibilityLabel="Passport photo" />
              ) : viewing.uri ? (
                <Mu>PDF sent · the desk opens it on their side.</Mu>
              ) : viewing.error ? (
                <Mu style={{ textAlign: "center", paddingHorizontal: 16 }}>{viewing.error}</Mu>
              ) : (
                <ActivityIndicator color={C.gold} />
              )}
            </View>
            <Text style={{ fontFamily: F.body600, fontSize: 13, color: scanColor(viewing.scan) }}>{scanLine(viewing.scan)}</Text>
            {viewing.scan.status === "rejected" && onScan && canEdit ? (
              <Button
                title="Scan again"
                icon="camera"
                variant="outline"
                onPress={() => {
                  const key = viewing.scan.personKey && people.some((pp) => pp.key === viewing.scan.personKey) ? viewing.scan.personKey : null;
                  setViewing(null);
                  scan(key);
                }}
                full
              />
            ) : null}
          </View>
        ) : null}
      </Sheet>

      <PassengerDetailsSheet
        person={editing}
        legs={legs}
        saving={saving}
        canEdit={canEdit}
        onClose={() => setOpen(null)}
        onToggleLeg={(li) => editing && toggle(editing.key, li)}
        onScan={onScan ? () => editing && scan(editing.key) : undefined}
        onSave={(field, value) => editing && setField(editing.key, field, value)}
      />
    </View>
  );
}

function PassengerDetailsSheet({
  person,
  legs,
  saving,
  canEdit,
  onClose,
  onSave,
  onToggleLeg,
  onScan
}: {
  person: LegPerson | null;
  legs: LegRow[];
  saving: boolean;
  canEdit: boolean;
  onClose: () => void;
  onSave: (field: keyof LegPerson, value: string) => void;
  onToggleLeg: (li: number) => void;
  onScan?: () => void;
}) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  useEffect(() => setDraft({}), [person?.key]);
  if (!person) return null;
  const val = (k: keyof LegPerson) => draft[k as string] ?? String(person[k] || "");
  const blur = (k: keyof LegPerson) => {
    if (draft[k as string] === undefined) return;
    onSave(k, draft[k as string]);
    const { [k as string]: _, ...rest } = draft;
    setDraft(rest);
  };
  return (
    <Sheet visible title={person.name || "Passenger"} onClose={onClose}>
      {onScan ? <Button title="Scan passport with the camera" icon="camera" variant="outline" onPress={onScan} full style={{ marginBottom: 14 }} /> : null}
      <Label>Flies on</Label>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
        {legs.map((l, i) => (
          <Chip key={l.index} label={`${person.legs[i] ? "✓ " : ""}L${i + 1} ${l.from}→${l.to}`} on={Boolean(person.legs[i])} onPress={() => canEdit && !saving && onToggleLeg(i)} />
        ))}
      </View>
      <Field label="Full name" value={val("name")} onChangeText={(v) => setDraft({ ...draft, name: v })} onBlur={() => blur("name")} error={!val("name")} />
      <DateField label="Date of birth" value={String(person.dob || "")} onChange={(v) => onSave("dob", v)} error={!person.dob} placeholder="Choose the date" />
      <NationalityField value={String(person.nationality || "")} onChange={(v) => onSave("nationality", v)} error={!person.nationality} />
      <Field label="Passport no." value={val("passport")} onChangeText={(v) => setDraft({ ...draft, passport: v })} onBlur={() => blur("passport")} autoCapitalize="characters" error={!val("passport")} />
      <DateField label="Passport expiry" value={String(person.expiry || "")} onChange={(v) => onSave("expiry", v)} error={!person.expiry} placeholder="Choose the date" />
      <Mu>{saving ? "Saving…" : "Each change is saved when you leave the field."}</Mu>
    </Sheet>
  );
}

/* ───────────── client trip page ───────────── */

export function ClientTripPageCard({ tripId, initial, onShare }: { tripId: string; initial: ClientLinkState | null; onShare?: (url: string) => void }) {
  const { p } = useTheme();
  const [link, setLink] = useState<ClientLinkState | null>(initial);
  const [showPrices, setShowPrices] = useState(Boolean(initial?.showPrices));
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setLink(initial);
    setShowPrices(Boolean(initial?.showPrices));
  }, [initial]);
  if (!link) return null;
  const shared = link.state === "shared";
  const share = async () => {
    setBusy(true);
    try {
      const res = await api.curator.shareClientLink(tripId, showPrices);
      if (res?.data?.state) setLink(res.data);
      toast(res?.data?.emailed ? "Folio sent to your client by email." : "Folio authorised. Send the link to your client.");
      if (res?.data?.url && !res?.data?.emailed) onShare?.(res.data.url);
    } catch (err: any) {
      toast(err?.message || "The Folio could not be shared.", "error");
    } finally {
      setBusy(false);
    }
  };
  const revoke = async () => {
    if (!(await confirm("Withdraw the Folio? The link stops working at once.", { title: "Withdraw Folio", ok: "Withdraw", danger: true }))) return;
    setBusy(true);
    try {
      const res = await api.curator.revokeClientLink(tripId);
      if (res?.data?.state) setLink(res.data);
      toast("Folio withdrawn.");
    } catch (err: any) {
      toast(err?.message || "The link could not be withdrawn.", "error");
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    await Clipboard.setStringAsync(link.url);
    toast("Folio link copied.");
  };
  const preview = webLink(`/t/${encodeURIComponent(tripId)}?preview=curator&prices=${showPrices ? 1 : 0}`);
  const stateLabel = shared ? "Shared" : link.state === "revoked" ? "Withdrawn" : link.state === "expired" ? "Expired" : "Not shared";
  return (
    <LinearGradient colors={[p.heroFrom, p.surface]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 22, padding: 16, gap: 12, borderWidth: 1, borderColor: p.border }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ fontFamily: F.sora600, fontSize: 15, color: p.text }}>Your OrbAero Folio</Text>
        <Text style={{ fontFamily: F.body600, fontSize: 11, color: shared ? p.green : p.textMuted }}>{stateLabel}</Text>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44, gap: 10 }}>
        <Text style={{ fontFamily: F.body500, fontSize: 13, color: p.text, flex: 1 }}>Show prices and payment status</Text>
        <Switch value={showPrices} onChange={setShowPrices} label="Show prices and payment status" disabled={busy || link.state === "expired"} />
      </View>
      {shared ? (
        <>
          <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }}>
            Authorised by {link.authorisedBy || "you"}
            {link.authorisedAt ? ` · ${dayText(link.authorisedAt)}` : ""} · expires {link.expiresAt ? dayText(link.expiresAt) : "after the trip"}
          </Text>
          {showPrices !== link.showPrices ? <GradientButton title={busy ? "Updating…" : "Update the Folio"} compact onPress={share} disabled={busy} busy={busy} /> : null}
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            {onShare ? <PillButton title="Send to client" icon="share" onPress={() => onShare(link.url)} /> : null}
            <PillButton title="Copy link" tone="muted" onPress={copy} />
            {preview ? <PillButton title="Preview" tone="muted" onPress={() => WebBrowser.openBrowserAsync(preview)} /> : null}
            <PillButton title="Withdraw" tone="danger" onPress={revoke} disabled={busy} />
          </View>
        </>
      ) : link.state === "expired" ? (
        <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }}>The Folio ended with the trip.</Text>
      ) : (
        <>
          <GradientButton title={busy ? "Sending…" : "Authorise and send to client"} compact onPress={share} disabled={busy} busy={busy} />
          {preview ? <PillButton title="Preview what the client sees" tone="muted" onPress={() => WebBrowser.openBrowserAsync(preview)} style={{ alignSelf: "flex-start" }} /> : null}
        </>
      )}
    </LinearGradient>
  );
}

/* ───────────── ask the desk to cancel ───────────── */

export function CancelTripCard({
  bookingId,
  tripRef,
  request,
  onClose,
  onDone,
  bare
}: {
  bookingId: string;
  tripRef: string;
  request: { status: string; reason: string; note: string; at: string; answer?: string } | null;
  onClose: () => void;
  onDone: () => void;
  bare?: boolean;
}) {
  const [p, setP] = useState<any>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  useEffect(() => {
    api.registry
      .cancellation(bookingId)
      .then((res) => setP(res.data))
      .catch(() => setP(null));
  }, [bookingId]);
  const pending = request?.status === "requested";
  const cur = p?.currency || "EUR";
  const send = async () => {
    if (!reason) return setMsg({ tone: "err", text: "Choose the reason for the cancellation." });
    setBusy(true);
    setMsg(null);
    try {
      await api.registry.requestCancellation(bookingId, { reason, note: note.trim() || undefined });
      setMsg({ tone: "ok", text: "Sent to the desk. They confirm the cancellation and the fee; you are told here and by message." });
      onDone();
    } catch (e: any) {
      setMsg({ tone: "err", text: e?.message || "The request could not be sent." });
    } finally {
      setBusy(false);
    }
  };
  const content = (
    <>
      {pending && request ? (
        <Mu>
          Requested on {dayText(request.at)} · {request.reason}
          {request.note ? ` · ${request.note}` : ""}. The desk is reviewing it.
        </Mu>
      ) : (
        <View>
          {p ? (
            <T style={{ marginBottom: 10 }}>
              Under the cancellation terms{p.daysBefore !== null && p.daysBefore >= 0 ? ` (${p.daysBefore} days before departure)` : ""}, the fee is <Text style={{ fontWeight: "700" }}>{p.termsPct} %</Text> · {money(p.fee, cur, 2)}.{" "}
              {p.refund > 0.005 ? `${money(p.refund, cur, 2)} would be refunded to your client.` : p.stillOwed > 0.005 ? `${money(p.stillOwed, cur, 2)} of the fee is still to be paid.` : ""} The desk confirms the final fee.
            </T>
          ) : null}
          {request?.status === "declined" ? <Mu>Your last request was not taken{request.answer ? `: ${request.answer}` : "."}</Mu> : null}
          <Select label="Reason" value={reason} onChange={setReason} placeholder="Choose the reason" options={CANCEL_REASONS.map((r) => ({ label: r, value: r }))} />
          <Field label="Note for the desk (optional)" value={note} onChangeText={setNote} multiline rows={3} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button title="Back" variant="outline" onPress={onClose} style={{ flex: 1 }} />
            <Button title={busy ? "Sending…" : "Ask the desk to cancel"} variant="danger" disabled={busy || !reason} onPress={send} style={{ flex: 2 }} />
          </View>
        </View>
      )}
      {msg ? <Notice tone={msg.tone === "ok" ? "ok" : "bad"} style={{ marginTop: 10 }}>{msg.text}</Notice> : null}
    </>
  );
  return bare ? content : <Card title={`Cancel ${tripRef}`} right={<PillButton title="Close" tone="muted" onPress={onClose} />}>{content}</Card>;
}

export { Checkbox };
