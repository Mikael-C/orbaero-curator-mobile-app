/** Adding a client (company or person), as on the web portal's Clients page and in the request form. */
import React, { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { api } from "@/lib/api";
import { useTheme } from "@/theme/ThemeProvider";
import { F } from "@/theme/typography";
import { Button, Field, GradientButton, Label, Mu, Notice, SegmentedControl, Sheet, StatusChip, T, initialsOf, toast } from "./ui";
import { NameFields, PhoneField } from "./fields";

export interface CuratorClient {
  id: string;
  name: string;
  type: "Company" | "Person";
  authorisedPerson: string;
  assistant: string;
  email: string;
  whatsapp: string;
  documentsTo: string;
  trips: number;
  requests: number;
  lastTrip: string;
  missingPassports: number;
  linked: boolean;
  people?: number;
  followUps?: number;
}

const EMPTY = { companyName: "", ownerName: "", assistantName: "", assistantEmail: "", email: "", whatsapp: "" };

export function AddClientSheet({ visible, onClose, onSaved }: { visible: boolean; onClose: () => void; onSaved: (id: string) => void }) {
  const [type, setType] = useState<"company" | "person">("company");
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existing, setExisting] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    if (visible) {
      setType("company");
      setForm(EMPTY);
      setError(null);
      setExisting(null);
    }
  }, [visible]);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const save = async () => {
    const wa = form.whatsapp.trim();
    if (wa && !wa.startsWith("+")) {
      setError("Choose the country code for the WhatsApp number.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await api.curator.addClient({ type, ...form });
      toast(`${type === "company" ? form.companyName : form.ownerName} added to your clients.`);
      onSaved(res.data.id);
    } catch (err: any) {
      if (err?.code === "EXISTS" && err?.data?.client) setExisting(err.data.client);
      else if (err?.code === "ALREADY_YOURS" && err?.data?.client) onSaved(err.data.client.id);
      else setError(err?.message || "The client could not be saved.");
    } finally {
      setSaving(false);
    }
  };
  const link = async () => {
    if (!existing) return;
    setSaving(true);
    try {
      await api.curator.linkClient(existing.id);
      toast(`${existing.name} linked to your clients.`);
      onSaved(existing.id);
    } catch (err: any) {
      setError(err?.message || "The client could not be linked.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Sheet
      visible={visible}
      title="Add client"
      onClose={onClose}
      footer={
        existing ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button title="Back" variant="outline" onPress={() => setExisting(null)} style={{ flex: 1 }} />
            <GradientButton title={saving ? "Linking…" : "Link to my clients"} compact onPress={link} disabled={saving} busy={saving} style={{ flex: 2 }} />
          </View>
        ) : (
          <GradientButton title={saving ? "Saving…" : "Add client"} onPress={save} disabled={saving} busy={saving} />
        )
      }
    >
      {existing ? (
        <T>
          The desk already has {existing.name} with this email. Link them to your list instead of creating a copy.
        </T>
      ) : (
        <View>
          <SegmentedControl
            options={[
              { value: "company", label: "Company" },
              { value: "person", label: "Private person" }
            ]}
            value={type}
            onChange={setType}
            style={{ marginBottom: 14 }}
          />
          {type === "company" ? <Field label="Company" value={form.companyName} onChangeText={(v) => set("companyName", v)} /> : null}
          {type === "company" ? <Label>Authorised owner</Label> : null}
          <NameFields value={form.ownerName} onChange={(full) => set("ownerName", full)} />
          <Field label="Email" value={form.email} onChangeText={(v) => set("email", v)} keyboardType="email-address" autoCapitalize="none" />
          <PhoneField label="WhatsApp" value={form.whatsapp} onChange={(v) => set("whatsapp", v)} />
          <Label>Assistant (optional)</Label>
          <NameFields value={form.assistantName} onChange={(full) => set("assistantName", full)} required={false} />
          <Field label="Assistant email (optional)" value={form.assistantEmail} onChangeText={(v) => set("assistantEmail", v)} keyboardType="email-address" autoCapitalize="none" />
          {error ? <Notice tone="bad">{error}</Notice> : null}
          <Mu>Adding a client creates the account and its authorised person once. If the desk already has them, you can link them instead.</Mu>
        </View>
      )}
    </Sheet>
  );
}

/** A client card (screen 07): initials tile, name and owner, status chips, Open and New request. */
export function ClientCard({ c }: { c: CuratorClient }) {
  const { p } = useTheme();
  return (
    <View style={{ borderRadius: 22, backgroundColor: p.surface, padding: 16, gap: 12, borderWidth: 1, borderColor: p.border }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <LinearGradient colors={p.scheme === "dark" ? ["#2C3D6B", "#1A2440"] : [p.surface2, "#E4DCCB"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 46, height: 46, borderRadius: 16, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontFamily: F.sora700, fontSize: 15, color: p.sky }}>{initialsOf(c.name)}</Text>
        </LinearGradient>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: F.body700, fontSize: 15, color: p.text }} numberOfLines={1}>
            {c.name}
          </Text>
          <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted, marginTop: 2 }} numberOfLines={1}>
            {[c.type, c.authorisedPerson ? `${c.authorisedPerson} (owner)` : ""].filter(Boolean).join(" · ")}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <StatusChip kind="locked">{`${c.trips} trip${c.trips === 1 ? "" : "s"}${c.lastTrip && c.lastTrip !== "—" ? ` · last ${c.lastTrip}` : ""}`}</StatusChip>
        {c.missingPassports ? <StatusChip kind="action">{`${c.missingPassports} passport${c.missingPassports === 1 ? "" : "s"} missing`}</StatusChip> : null}
        {c.followUps ? <StatusChip kind="waiting">{`${c.followUps} follow-up${c.followUps === 1 ? "" : "s"}`}</StatusChip> : null}
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button title="Open" variant="outline" onPress={() => router.push(`/clients/${encodeURIComponent(c.id)}`)} style={{ flex: 1, minHeight: 44 }} />
        <Pressable
          onPress={() => router.push(`/requests/new?client=${encodeURIComponent(c.id)}`)}
          accessibilityRole="button"
          style={{ flex: 1, minHeight: 44, borderRadius: 14, backgroundColor: p.gold, alignItems: "center", justifyContent: "center" }}
        >
          <Text style={{ fontFamily: F.body700, fontSize: 13, color: p.onGold }}>New request</Text>
        </Pressable>
      </View>
    </View>
  );
}
