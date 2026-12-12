import { useTheme } from "@/theme/ThemeProvider";
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { api } from "@/lib/api";
import { dayText, todayIso } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { Actions, Button, Card, Checkbox, DateField, Field, H1, Label, LoadState, Mu, Notice, Pill, Row, Screen, Segmented, Select, Sheet, Sub, T, confirm, toast } from "@/components/ui";
import { NameFields } from "@/components/fields";
import { C } from "@/components/theme";

interface Person {
  id: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  canBook: boolean;
  canApprove: boolean;
  receivesDocuments: boolean;
  note?: string;
}
interface Note {
  id: string;
  kind: string;
  text: string;
  followUpAt?: string;
  visibility: "shared" | "private";
  at: string;
  by: string;
  byEmail: string;
  byRole?: string;
  doneAt?: string;
}
interface ClientCard {
  id: string;
  accountNumber: string;
  type: "company" | "person";
  companyName: string;
  ownerName: string;
  email: string;
  phone: string;
  whatsapp: string;
  assistantName: string;
  assistantEmail: string;
  documentsTo: string;
  streetAddress: string;
  cityPostalCountry: string;
  vatNumber: string;
  preferredJetCategory: string;
  tags: string[];
  preferences: Record<string, string>;
  keyDates: { id: string; label: string; date: string }[];
  authorisedPersons: Person[];
  notes: Note[];
  linked: boolean;
  personRoles: string[];
  noteKinds: string[];
}

const KIND_LABEL: Record<string, string> = { note: "Note", call: "Call", meeting: "Meeting", follow_up: "Follow-up", preference: "Preference", complaint: "Complaint" };
const PREF_FIELDS: { key: string; label: string; ph: string }[] = [
  { key: "catering", label: "Catering", ph: "e.g. no shellfish, sparkling water, halal" },
  { key: "cabin", label: "Cabin", ph: "e.g. temperature, newspapers, flowers" },
  { key: "aircraft", label: "Aircraft", ph: "e.g. prefers Global 6000, no turboprops" },
  { key: "airports", label: "Airports & FBOs", ph: "e.g. Farnborough over Luton, Signature at LBG" },
  { key: "ground", label: "Ground transport", ph: "e.g. S-Class, driver waits airside" },
  { key: "pets", label: "Pets", ph: "e.g. travels with a small dog" },
  { key: "other", label: "Other", ph: "" }
];
const JET_CATEGORIES = ["any", "Turboprop", "Light Jet", "Midsize Jet", "Super Midsize Jet", "Heavy Jet", "Ultra Long Range", "Helicopter"];
const err = (e: any, fallback: string) => toast(e?.message || fallback, "error");

/** A client (web: AgentClientDetailView): authorised persons, notes and follow-ups, account details, preferences. */
export default function ClientDetail() {
  useTheme();
  const { id: raw } = useLocalSearchParams<{ id: string }>();
  const clientId = decodeURIComponent(String(raw || ""));
  const { data, error, loading, reload, setData, refreshing, onRefresh } = useLoad<ClientCard>(() => api.curator.client(clientId), [clientId]);
  const [editing, setEditing] = useState(false);
  const [person, setPerson] = useState<Partial<Person> | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);

  if (!data)
    return (
      <Screen>
        <LoadState loading={loading} error={error} onRetry={() => reload()} />
      </Screen>
    );
  const c = data;
  const title = c.type === "company" ? c.companyName || c.ownerName : c.ownerName;
  // The server answers with the whole client card; anything else reloads it instead of showing half a card
  const isCard = (x: any): x is ClientCard => Boolean(x && Array.isArray(x.notes) && Array.isArray(x.authorisedPersons) && Array.isArray(x.keyDates));
  const apply = (res: any) => (isCard(res?.data) ? setData(res.data) : reload("silent"));
  const applyCard = (next: any) => (isCard(next) ? setData(next) : reload("silent"));
  const removePerson = async (p: Person) => {
    if (!(await confirm(`Remove ${p.name} from ${title}?`, { title: "Remove person", ok: "Remove", danger: true }))) return;
    try {
      apply(await api.curator.removeClientPerson(c.id, p.id));
      toast(`${p.name} removed.`);
    } catch (e) {
      err(e, "Could not remove this person.");
    }
  };
  const prefsSet = PREF_FIELDS.filter((f) => (c.preferences || {})[f.key]);

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Stack.Screen options={{ title: title || "Client" }} />
      <Mu>{c.accountNumber || "Account"}</Mu>
      <H1>{title}</H1>
      <Sub>
        {c.type === "company" ? `Company · authorised owner ${c.ownerName}` : "Person"}
        {c.tags?.length ? ` · ${c.tags.join(", ")}` : ""}
      </Sub>
      <Actions style={{ marginBottom: 12 }}>
        <Button title="Edit details" onPress={() => setEditing(true)} />
        <Button title="New request" variant="gold" onPress={() => router.push(`/requests/new?client=${encodeURIComponent(c.id)}`)} />
      </Actions>

      <Card title="Authorised persons" right={<Button title="+ Add person" small onPress={() => setPerson({ role: "Assistant", canBook: true, receivesDocuments: false, canApprove: false })} />}>
        <Row
          first
          align="flex-start"
          label={
            <View>
              <T>{c.ownerName}</T>
              <Mu>Owner · {[c.email, c.whatsapp].filter(Boolean).join(" · ")}</Mu>
            </View>
          }
          value={<Pill tone="ok">Books · approves</Pill>}
        />
        {c.assistantName ? (
          <Row
            align="flex-start"
            label={
              <View>
                <T>{c.assistantName}</T>
                <Mu>Assistant{c.assistantEmail ? ` · ${c.assistantEmail}` : ""}</Mu>
              </View>
            }
            value={<Pill tone="gr">{/assistant/.test(c.documentsTo) ? "Gets documents" : "Contact"}</Pill>}
          />
        ) : null}
        {c.authorisedPersons.map((p) => (
          <View key={p.id} style={{ borderTopWidth: 1, borderTopColor: C.line, paddingVertical: 10 }}>
            <T>{p.name}</T>
            <Mu>
              {[p.role, p.email, p.phone].filter(Boolean).join(" · ")}
              {p.note ? ` · ${p.note}` : ""}
            </Mu>
            <Actions style={{ marginTop: 6 }}>
              {p.canBook ? <Pill tone="gr">Books</Pill> : null}
              {p.canApprove ? <Pill tone="ok">Approves</Pill> : null}
              {p.receivesDocuments ? <Pill tone="inf">Documents</Pill> : null}
              <Button title="Edit" small variant="ghost" onPress={() => setPerson(p)} />
              <Button title="Remove" small variant="ghost" onPress={() => removePerson(p)} />
            </Actions>
          </View>
        ))}
        {c.authorisedPersons.length === 0 ? <Mu style={{ marginTop: 8 }}>Add the people who may book, approve or receive documents for this account.</Mu> : null}
      </Card>

      <NotesCard client={c} onChange={apply} />

      <Card title="Account">
        <Row first label={<Mu>Email</Mu>} value={c.email || "—"} />
        <Row label={<Mu>WhatsApp</Mu>} value={c.whatsapp || "—"} />
        {c.phone && c.phone !== c.whatsapp ? <Row label={<Mu>Phone</Mu>} value={c.phone} /> : null}
        <Row label={<Mu>Documents go to</Mu>} value={c.documentsTo || "—"} />
        <Row label={<Mu>Address</Mu>} value={[c.streetAddress, c.cityPostalCountry].filter(Boolean).join(", ") || "—"} />
        {c.vatNumber ? <Row label={<Mu>VAT / tax number</Mu>} value={c.vatNumber} /> : null}
        <Row label={<Mu>Preferred aircraft</Mu>} value={c.preferredJetCategory && c.preferredJetCategory !== "any" ? c.preferredJetCategory : "Any"} />
      </Card>

      <Card title="Preferences" right={<Button title="Edit" small onPress={() => setPrefsOpen(true)} />}>
        {prefsSet.map((f, i) => (
          <Row key={f.key} first={i === 0} align="flex-start" label={<Mu>{f.label}</Mu>} value={c.preferences[f.key]} />
        ))}
        {c.keyDates.map((d) => (
          <Row key={d.id} label={<Mu>{d.label}</Mu>} value={dayText(d.date)} />
        ))}
        {prefsSet.length === 0 && c.keyDates.length === 0 ? <Mu>Catering, cabin, aircraft and airport preferences, and dates worth remembering.</Mu> : null}
      </Card>

      <EditClientSheet
        visible={editing}
        client={c}
        onClose={() => setEditing(false)}
        onSaved={(next) => {
          applyCard(next);
          setEditing(false);
        }}
      />
      <PersonSheet
        client={c}
        person={person}
        onClose={() => setPerson(null)}
        onSaved={(next) => {
          applyCard(next);
          setPerson(null);
        }}
      />
      <PreferencesSheet
        visible={prefsOpen}
        client={c}
        onClose={() => setPrefsOpen(false)}
        onSaved={(next) => {
          applyCard(next);
          setPrefsOpen(false);
        }}
      />
    </Screen>
  );
}

function NotesCard({ client, onChange }: { client: ClientCard; onChange: (res: any) => void }) {
  const [text, setText] = useState("");
  const [kind, setKind] = useState("note");
  const [followUpAt, setFollowUpAt] = useState("");
  const [deskOnly, setDeskOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<"all" | "open">("all");
  const add = async () => {
    if (!text.trim() || saving) return;
    setSaving(true);
    try {
      onChange(await api.curator.addClientNote(client.id, { text, kind, followUpAt: followUpAt || undefined, visibility: deskOnly ? "private" : "shared" }));
      setText("");
      setFollowUpAt("");
      setKind("note");
      toast("Note added.");
    } catch (e) {
      err(e, "Could not add the note.");
    } finally {
      setSaving(false);
    }
  };
  const toggle = async (n: Note) => {
    try {
      onChange(await api.curator.updateClientNote(client.id, n.id, { done: !n.doneAt }));
    } catch (e) {
      err(e, "Could not update the note.");
    }
  };
  const remove = async (n: Note) => {
    if (!(await confirm("Remove this note?", { title: "Remove note", ok: "Remove", danger: true }))) return;
    try {
      onChange(await api.curator.removeClientNote(client.id, n.id));
    } catch (e) {
      err(e, "Could not remove the note.");
    }
  };
  const open = client.notes.filter((n) => n.followUpAt && !n.doneAt);
  const list = filter === "open" ? open : client.notes;
  const t = todayIso();
  return (
    <Card title="Notes and follow-ups">
      <Segmented
        small
        value={filter}
        onChange={setFilter}
        options={[
          ["all", `All · ${client.notes.length}`],
          ["open", `Open follow-ups · ${open.length}`]
        ]}
      />
      <Field value={text} onChangeText={setText} multiline rows={3} placeholder="Call notes, what they asked for, what to remember next time…" />
      <Select label="Kind" value={kind} onChange={setKind} options={(client.noteKinds || ["note"]).map((k) => ({ label: KIND_LABEL[k] || k, value: k }))} />
      <DateField label="Follow up on (optional)" value={followUpAt} onChange={setFollowUpAt} min={t} clearable />
      <Checkbox checked={deskOnly} onChange={setDeskOnly} label="Only me" />
      <Button title={saving ? "Saving…" : "Add note"} variant="primary" onPress={add} disabled={!text.trim() || saving} style={{ marginTop: 6, marginBottom: 6 }} />
      {list.map((n) => {
        const overdue = Boolean(n.followUpAt && !n.doneAt && n.followUpAt < t);
        return (
          <View key={n.id} style={{ borderTopWidth: 1, borderTopColor: C.line, paddingVertical: 10 }}>
            <T style={n.doneAt ? { textDecorationLine: "line-through", color: C.mute } : undefined}>{n.text}</T>
            <Mu>
              {KIND_LABEL[n.kind] || n.kind} · {n.by}
              {n.byRole && n.byRole !== "curator" ? " (desk)" : ""} · {dayText(n.at)}
              {n.visibility === "private" ? " · only you" : ""}
              {n.doneAt ? ` · done ${dayText(n.doneAt)}` : ""}
            </Mu>
            <Actions style={{ marginTop: 6 }}>
              {n.followUpAt ? <Pill tone={n.doneAt ? "gr" : overdue ? "bad" : "warn"}>{`${overdue ? "Overdue · " : "Follow up "}${dayText(n.followUpAt)}`}</Pill> : null}
              {n.followUpAt ? <Button title={n.doneAt ? "Reopen" : "Done"} small variant="ghost" onPress={() => toggle(n)} /> : null}
              {n.byEmail && n.byRole !== "desk" ? <Button title="Remove" small variant="ghost" onPress={() => remove(n)} /> : null}
            </Actions>
          </View>
        );
      })}
      {list.length === 0 ? <Mu>{filter === "open" ? "No open follow-ups." : "No notes yet."}</Mu> : null}
    </Card>
  );
}

function EditClientSheet({ visible, client, onClose, onSaved }: { visible: boolean; client: ClientCard; onClose: () => void; onSaved: (c: ClientCard) => void }) {
  const init = () => ({
    type: client.type,
    companyName: client.companyName,
    ownerName: client.ownerName,
    email: client.email,
    whatsapp: client.whatsapp,
    phone: client.phone,
    assistantName: client.assistantName,
    assistantEmail: client.assistantEmail,
    documentsTo: client.documentsTo,
    streetAddress: client.streetAddress,
    cityPostalCountry: client.cityPostalCountry,
    vatNumber: client.vatNumber,
    preferredJetCategory: client.preferredJetCategory || "any",
    tags: (client.tags || []).join(", ")
  });
  const [f, setF] = useState(init);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (visible) {
      setF(init());
      setError("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const set = (k: keyof ReturnType<typeof init>, v: string) => {
    setF((p) => ({ ...p, [k]: v }));
    setError("");
  };
  const save = async () => {
    setSaving(true);
    try {
      const res = await api.curator.updateClient(client.id, { ...f, tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean) });
      toast("Client details saved.");
      onSaved(res.data);
    } catch (e: any) {
      setError(e?.message || "Could not save.");
    } finally {
      setSaving(false);
    }
  };
  const jets = JET_CATEGORIES.includes(f.preferredJetCategory) ? JET_CATEGORIES : [...JET_CATEGORIES, f.preferredJetCategory];
  return (
    <Sheet visible={visible} title="Edit client" onClose={onClose} footer={<Button title={saving ? "Saving…" : "Save"} variant="primary" onPress={save} disabled={saving} full />}>
      <Segmented
        options={[
          ["company", "Company"],
          ["person", "Person"]
        ]}
        value={f.type}
        onChange={(v) => set("type", v)}
      />
      {f.type === "company" ? <Field label="Company" value={f.companyName} onChangeText={(v) => set("companyName", v)} /> : null}
      <Label>{f.type === "company" ? "Authorised owner" : "Name"}</Label>
      <NameFields value={f.ownerName} onChange={(full) => set("ownerName", full)} />
      <Field label="Email" value={f.email} onChangeText={(v) => set("email", v)} keyboardType="email-address" autoCapitalize="none" />
      <Field label="WhatsApp" value={f.whatsapp} onChangeText={(v) => set("whatsapp", v)} keyboardType="phone-pad" />
      <Field label="Other phone" value={f.phone} onChangeText={(v) => set("phone", v)} keyboardType="phone-pad" />
      <Label>Assistant</Label>
      <NameFields value={f.assistantName} onChange={(full) => set("assistantName", full)} required={false} />
      <Field label="Assistant email" value={f.assistantEmail} onChangeText={(v) => set("assistantEmail", v)} keyboardType="email-address" autoCapitalize="none" />
      <Select
        label="Documents go to"
        value={f.documentsTo}
        onChange={(v) => set("documentsTo", v)}
        options={[
          { label: "Owner", value: "owner" },
          { label: "Assistant", value: "assistant" },
          { label: "Owner and assistant", value: "owner and assistant" }
        ]}
      />
      <Select label="Preferred aircraft" value={f.preferredJetCategory} onChange={(v) => set("preferredJetCategory", v)} options={jets.map((j) => ({ label: j === "any" ? "Any" : j === "Heavy Jet" ? "Large Jet" : j, value: j }))} />
      <Field label="Street address" value={f.streetAddress} onChangeText={(v) => set("streetAddress", v)} />
      <Field label="City, postcode, country" value={f.cityPostalCountry} onChangeText={(v) => set("cityPostalCountry", v)} />
      <Field label="VAT / tax number" value={f.vatNumber} onChangeText={(v) => set("vatNumber", v)} />
      <Field label="Tags (comma separated)" value={f.tags} onChangeText={(v) => set("tags", v)} placeholder="e.g. repeat, family office, summer Med" />
      {error ? <Notice tone="bad">{error}</Notice> : null}
    </Sheet>
  );
}

function PersonSheet({ client, person, onClose, onSaved }: { client: ClientCard; person: Partial<Person> | null; onClose: () => void; onSaved: (c: ClientCard) => void }) {
  const blank = (p: Partial<Person> | null) => ({
    name: p?.name || "",
    role: p?.role || "Assistant",
    email: p?.email || "",
    phone: p?.phone || "",
    canBook: !!p?.canBook,
    canApprove: !!p?.canApprove,
    receivesDocuments: !!p?.receivesDocuments,
    note: p?.note || ""
  });
  const [f, setF] = useState(() => blank(person));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setF(blank(person));
    setError("");
  }, [person]);
  const set = (k: keyof ReturnType<typeof blank>, v: any) => {
    setF((p) => ({ ...p, [k]: v }));
    setError("");
  };
  const save = async () => {
    if (!f.name.trim()) return setError("Add the person’s name.");
    if (!f.email.trim() && !f.phone.trim()) return setError("Add an email or a phone number.");
    setSaving(true);
    try {
      const res = person?.id ? await api.curator.updateClientPerson(client.id, person.id, f) : await api.curator.addClientPerson(client.id, f);
      toast(person?.id ? `${f.name} updated.` : `${f.name} added to the account.`);
      onSaved(res.data);
    } catch (e: any) {
      setError(e?.message || "Could not save.");
    } finally {
      setSaving(false);
    }
  };
  const roles = client.personRoles && client.personRoles.length ? client.personRoles : ["Assistant"];
  return (
    <Sheet
      visible={Boolean(person)}
      title={person?.id ? "Edit authorised person" : "Add authorised person"}
      onClose={onClose}
      footer={<Button title={saving ? "Saving…" : person?.id ? "Save" : "Add person"} variant="primary" onPress={save} disabled={saving} full />}
    >
      <NameFields value={f.name} onChange={(full) => set("name", full)} />
      <Select label="Role" value={f.role} onChange={(v) => set("role", v)} options={(roles.includes(f.role) ? roles : [...roles, f.role]).map((r) => ({ label: r, value: r }))} />
      <Field label="Email" value={f.email} onChangeText={(v) => set("email", v)} keyboardType="email-address" autoCapitalize="none" />
      <Field label="Phone / WhatsApp" value={f.phone} onChangeText={(v) => set("phone", v)} keyboardType="phone-pad" />
      <Checkbox checked={f.canBook} onChange={(v) => set("canBook", v)} label="May request and book trips" />
      <Checkbox checked={f.canApprove} onChange={(v) => set("canApprove", v)} label="May approve quotes and sign" />
      <Checkbox checked={f.receivesDocuments} onChange={(v) => set("receivesDocuments", v)} label="Receives documents" />
      <Field label="Note" value={f.note} onChangeText={(v) => set("note", v)} placeholder="e.g. only for European trips" style={{ marginTop: 8 }} />
      {error ? <Notice tone="bad">{error}</Notice> : null}
    </Sheet>
  );
}

function PreferencesSheet({ visible, client, onClose, onSaved }: { visible: boolean; client: ClientCard; onClose: () => void; onSaved: (c: ClientCard) => void }) {
  const [prefs, setPrefs] = useState<Record<string, string>>({});
  const [dates, setDates] = useState<{ id: string; label: string; date: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!visible) return;
    setPrefs(Object.fromEntries(PREF_FIELDS.map((f) => [f.key, (client.preferences || {})[f.key] || ""])));
    setDates(client.keyDates.length ? client.keyDates : []);
    setError("");
  }, [visible, client]);
  const save = async () => {
    const bad = dates.find((d) => (d.label.trim() && !d.date) || (!d.label.trim() && d.date));
    if (bad) return setError("Each date needs a label and a date.");
    setSaving(true);
    try {
      const res = await api.curator.updateClient(client.id, { preferences: prefs, keyDates: dates.filter((d) => d.label.trim() && d.date) });
      toast("Preferences saved.");
      onSaved(res.data);
    } catch (e: any) {
      setError(e?.message || "Could not save.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Sheet visible={visible} title="Preferences and key dates" onClose={onClose} footer={<Button title={saving ? "Saving…" : "Save"} variant="primary" onPress={save} disabled={saving} full />}>
      {PREF_FIELDS.map((f) => (
        <Field key={f.key} label={f.label} value={prefs[f.key] || ""} placeholder={f.ph} onChangeText={(v) => setPrefs((p) => ({ ...p, [f.key]: v }))} />
      ))}
      <Label>Key dates (birthdays, anniversaries, recurring trips)</Label>
      {dates.map((d, i) => (
        <View key={d.id} style={{ borderWidth: 1, borderColor: C.line, borderRadius: 8, padding: 10, marginBottom: 8, backgroundColor: C.white }}>
          <Field value={d.label} placeholder="e.g. Mrs Ade's birthday" onChangeText={(v) => setDates((l) => l.map((x, j) => (j === i ? { ...x, label: v } : x)))} />
          <DateField value={d.date} onChange={(v) => setDates((l) => l.map((x, j) => (j === i ? { ...x, date: v } : x)))} />
          <Button title="Remove" small variant="ghost" onPress={() => setDates((l) => l.filter((_, j) => j !== i))} />
        </View>
      ))}
      <Button title="+ Add date" small onPress={() => setDates((l) => [...l, { id: `kd-${Date.now().toString(36)}`, label: "", date: "" }])} style={{ alignSelf: "flex-start", marginBottom: 8 }} />
      {error ? <Notice tone="bad">{error}</Notice> : null}
    </Sheet>
  );
}
