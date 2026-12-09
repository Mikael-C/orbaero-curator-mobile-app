/** Adding a client (company or person), as on the web portal's Clients page and in the request form. */
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { api } from "@/lib/api";
import { Actions, Button, Field, Label, Mu, Notice, Segmented, Sheet, T, toast } from "./ui";
import { NameFields } from "./fields";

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
          <Actions style={{ justifyContent: "flex-end" }}>
            <Button title="Back" onPress={() => setExisting(null)} />
            <Button title={saving ? "Linking…" : "Link to my clients"} variant="primary" onPress={link} disabled={saving} />
          </Actions>
        ) : (
          <Button title={saving ? "Saving…" : "Add client"} variant="primary" onPress={save} disabled={saving} full />
        )
      }
    >
      {existing ? (
        <T>
          The desk already has {existing.name} with this email. Link them to your list instead of creating a copy.
        </T>
      ) : (
        <View>
          <Segmented
            options={[
              ["company", "Company"],
              ["person", "Person"]
            ]}
            value={type}
            onChange={setType}
          />
          {type === "company" ? <Field label="Company" value={form.companyName} onChangeText={(v) => set("companyName", v)} /> : null}
          {type === "company" ? <Label>Authorised owner</Label> : null}
          <NameFields value={form.ownerName} onChange={(full) => set("ownerName", full)} />
          <Field label="Email" value={form.email} onChangeText={(v) => set("email", v)} keyboardType="email-address" autoCapitalize="none" />
          <Field label="WhatsApp" value={form.whatsapp} onChangeText={(v) => set("whatsapp", v)} keyboardType="phone-pad" placeholder="+234…" />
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
