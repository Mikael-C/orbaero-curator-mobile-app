/** Curator trip page pieces: passengers per leg, the client trip page, and asking the desk to cancel. */
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import { api, type ClientLinkState } from "@/lib/api";
import { webLink } from "@/lib/config";
import { CANCEL_REASONS, dayShort, dayText, joinName, money, nameOk, type NameParts } from "@/lib/format";
import { PAX_FIELDS, legInfo, missingOf, whenLabel, type LegPerson, type LegRow } from "@/lib/legPassengers";
import { Actions, Button, Card, Checkbox, DateField, Field, LinkText, Mu, Notice, Pill, Row, Select, Sheet, T, confirm, toast } from "./ui";
import { NationalityField } from "./fields";
import { C } from "./theme";

/* ───────────── passengers per leg ───────────── */

const dot = (sev: string) => ({ ok: "#5d9a6c", warn: "#d9a23a", bad: "#c9473e", flown: "#aab1b8" })[sev] || "#aab1b8";

export function LegPassengersPanel({
  legs,
  people: initial,
  canEdit,
  isCancelled = false,
  onSave
}: {
  legs: LegRow[];
  people: LegPerson[];
  canEdit: boolean;
  isCancelled?: boolean;
  onSave: (people: LegPerson[], what: string) => Promise<void>;
}) {
  const [people, setPeople] = useState<LegPerson[]>(initial);
  const [open, setOpen] = useState<string | null>(null);
  const [newName, setNewName] = useState<NameParts>({ first: "", middle: "", last: "" });
  const [saving, setSaving] = useState(false);
  const [addError, setAddError] = useState("");
  useEffect(() => setPeople(initial), [initial]);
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

  return (
    <View>
      <Card title="Legs">
        {legs.map((l, i) => {
          const x = infos[i];
          return (
            <Row
              key={l.index}
              first={i === 0}
              align="flex-start"
              label={
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <View style={{ width: 9, height: 9, borderRadius: 5, marginTop: 6, backgroundColor: isCancelled ? "#aab1b8" : dot(x.sev) }} />
                  <View style={{ flex: 1 }}>
                    <T bold>
                      {i + 1} · {l.from} → {l.to}
                    </T>
                    <Mu>{[dayShort(l.date), l.departs, isCancelled ? "" : whenLabel(x.hoursToGo)].filter(Boolean).join(" · ")}</Mu>
                    <Mu>
                      {l.pax} pax · {x.named} named{l.pets ? ` · ${l.pets} pet${l.pets === 1 ? "" : "s"}` : ""}
                      {l.weapons ? ` · ${l.weapons} weapon` : ""}
                    </Mu>
                    {!isCancelled && x.sev !== "flown" && x.issues.length ? <Text style={{ color: x.sev === "bad" ? C.red : C.amber, fontSize: 13 }}>{x.issues.join(" · ")}</Text> : null}
                  </View>
                </View>
              }
              value={
                isCancelled ? <Pill tone="gr">Cancelled</Pill> : x.sev === "ok" ? <Pill tone="ok">Ready</Pill> : x.sev === "flown" ? <Pill tone="gr">Flown</Pill> : <Pill tone={x.sev === "bad" ? "bad" : "warn"}>Blocked</Pill>
              }
            />
          );
        })}
        <Mu style={{ marginTop: 6 }}>Amber: something is missing and the leg is more than 48 h away. Red: missing within 48 h, or more people ticked than booked.</Mu>
      </Card>

      <Card title="Who flies which leg">
        {people.length === 0 ? <Mu>No passengers named yet.</Mu> : null}
        {people.map((p, pi) => {
          const m = missingOf(p);
          return (
            <View key={p.key} style={{ borderTopWidth: pi === 0 ? 0 : 1, borderTopColor: C.line, paddingVertical: 10 }}>
              <Pressable onPress={() => canEdit && setOpen(p.key)} disabled={!canEdit}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                  <T bold style={{ flex: 1 }}>
                    {p.name || "No name"}
                  </T>
                  {canEdit ? <LinkText onPress={() => setOpen(p.key)}>Details</LinkText> : null}
                </View>
                {isCancelled ? null : m.length ? <Text style={{ color: C.red, fontSize: 13 }}>Missing: {m.join(", ")}</Text> : <Mu>complete</Mu>}
              </Pressable>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 6 }}>
                {legs.map((l, i) => (
                  <Pressable
                    key={l.index}
                    disabled={!canEdit || saving}
                    onPress={() => toggle(p.key, i)}
                    style={{
                      borderWidth: 1,
                      borderColor: p.legs[i] ? C.nav : C.line,
                      backgroundColor: p.legs[i] ? C.nav : C.white,
                      borderRadius: 8,
                      paddingVertical: 6,
                      paddingHorizontal: 10,
                      opacity: !canEdit || saving ? 0.6 : 1
                    }}
                  >
                    <Text style={{ color: p.legs[i] ? C.white : C.ink, fontSize: 13 }}>
                      {p.legs[i] ? "✓ " : ""}L{i + 1} {l.from}→{l.to}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          );
        })}
        {unnamed.some(Boolean) ? (
          <Row label={<Mu>Not named yet</Mu>} value={<Text style={{ color: C.red, fontSize: 13 }}>{unnamed.map((v, i) => (v ? `L${i + 1}: ${v}` : "")).filter(Boolean).join(" · ")}</Text>} />
        ) : null}
        <Row
          label={<Mu>Ticked / booked</Mu>}
          value={
            <Text style={{ fontSize: 13 }}>
              {legs.map((l, i) => {
                const t = people.filter((p) => p.legs[i]).length;
                return (
                  <Text key={l.index} style={{ color: t > l.pax ? C.red : t < l.pax ? C.amber : C.mute }}>
                    {i ? "  " : ""}L{i + 1} {t}/{l.pax}
                  </Text>
                );
              })}
            </Text>
          }
        />
        {canEdit ? (
          <View style={{ marginTop: 8 }}>
            <Field label="First name" value={newName.first} onChangeText={(v) => (setNewName((n) => ({ ...n, first: v })), setAddError(""))} autoCapitalize="words" />
            <Field label="Middle name (optional)" value={newName.middle} onChangeText={(v) => setNewName((n) => ({ ...n, middle: v }))} autoCapitalize="words" />
            <Field label="Last name" value={newName.last} onChangeText={(v) => (setNewName((n) => ({ ...n, last: v })), setAddError(""))} autoCapitalize="words" />
            <Button title="Add passenger" onPress={add} disabled={!nameOk(newName) || saving} />
            <Mu style={{ marginTop: 6 }}>
              {addError ? <Text style={{ color: C.red }}>{addError}</Text> : saving ? "Saving…" : "Names and ticks are logged; no new version. Seat counts change in a revision."}
            </Mu>
          </View>
        ) : null}
      </Card>

      <PassengerDetailsSheet person={editing} saving={saving} onClose={() => setOpen(null)} onSave={(field, value) => editing && setField(editing.key, field, value)} />
    </View>
  );
}

function PassengerDetailsSheet({
  person,
  saving,
  onClose,
  onSave
}: {
  person: LegPerson | null;
  saving: boolean;
  onClose: () => void;
  onSave: (field: keyof LegPerson, value: string) => void;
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

export function ClientTripPageCard({ tripId, initial }: { tripId: string; initial: ClientLinkState | null }) {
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
      toast(res?.data?.emailed ? "Trip page sent to your client by email." : "Trip page authorised. Copy the link and send it to your client.");
    } catch (err: any) {
      toast(err?.message || "The trip page could not be shared.", "error");
    } finally {
      setBusy(false);
    }
  };
  const revoke = async () => {
    if (!(await confirm("Revoke the client trip page? The link stops working at once.", { title: "Revoke link", ok: "Revoke", danger: true }))) return;
    setBusy(true);
    try {
      const res = await api.curator.revokeClientLink(tripId);
      if (res?.data?.state) setLink(res.data);
      toast("Client trip page revoked.");
    } catch (err: any) {
      toast(err?.message || "The link could not be revoked.", "error");
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    await Clipboard.setStringAsync(link.url);
    toast("Link copied.");
  };
  const host = link.url ? link.url.replace(/^https?:\/\//, "") : "";
  const preview = webLink(`/t/${encodeURIComponent(tripId)}?preview=curator&prices=${showPrices ? 1 : 0}`);
  return (
    <Card
      title="Client trip page"
      right={shared ? <Pill tone="ok">Shared</Pill> : link.state === "revoked" ? <Pill tone="bad">Revoked</Pill> : <Pill tone="gr">{link.state === "expired" ? "Expired" : "Not shared"}</Pill>}
    >
      <Mu numberOfLines={1}>{host || "Link made when you authorise it"} · opens in any browser, no login</Mu>
      <Row
        label="Curator authorisation"
        value={
          shared ? (
            <View style={{ alignItems: "flex-end" }}>
              <Mu>
                Authorised by {link.authorisedBy || "you"}
                {link.authorisedAt ? ` · ${dayText(link.authorisedAt)}` : ""}
              </Mu>
              <LinkText onPress={copy}>Copy link</LinkText>
            </View>
          ) : link.state === "expired" ? (
            <Mu>Expired 7 days after the last flight</Mu>
          ) : (
            <Button title={busy ? "Sending…" : "Authorise and send"} variant="primary" small disabled={busy} onPress={share} />
          )
        }
      />
      <Row
        label="Show prices and payment status"
        value={
          <View style={{ alignItems: "flex-end" }}>
            <LinkText onPress={() => !busy && setShowPrices(!showPrices)}>{showPrices ? "Shown · hide" : "Hidden · show"}</LinkText>
            {shared && showPrices !== link.showPrices ? <Button title="Update" small disabled={busy} onPress={share} style={{ marginTop: 6 }} /> : null}
          </View>
        }
      />
      <Row label="Link expires" value={link.expiresAt ? dayText(link.expiresAt) : "7 days after the last flight"} />
      <Actions style={{ justifyContent: "flex-end", marginTop: 8 }}>
        {shared ? <Button title="Revoke" variant="danger" small disabled={busy} onPress={revoke} /> : null}
        {preview ? <Button title="Preview client view" small onPress={() => WebBrowser.openBrowserAsync(preview)} /> : null}
      </Actions>
    </Card>
  );
}

/* ───────────── ask the desk to cancel ───────────── */

export function CancelTripCard({
  bookingId,
  tripRef,
  request,
  onClose,
  onDone
}: {
  bookingId: string;
  tripRef: string;
  request: { status: string; reason: string; note: string; at: string; answer?: string } | null;
  onClose: () => void;
  onDone: () => void;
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
  return (
    <Card title={`Cancel ${tripRef}`} right={<LinkText onPress={onClose}>Close</LinkText>}>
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
          <Actions style={{ justifyContent: "flex-end" }}>
            <Button title="Back" onPress={onClose} />
            <Button title={busy ? "Sending…" : "Ask the desk to cancel"} variant="primary" disabled={busy || !reason} onPress={send} />
          </Actions>
        </View>
      )}
      {msg ? <Notice tone={msg.tone === "ok" ? "ok" : "bad"} style={{ marginTop: 10 }}>{msg.text}</Notice> : null}
    </Card>
  );
}

export { Checkbox };
