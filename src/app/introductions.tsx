import { PhoneField } from "@/components/fields";
import { useTheme } from "@/theme/ThemeProvider";
import React, { useState } from "react";
import { View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { api } from "@/lib/api";
import { when as whenText } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { Actions, Button, GradientButton, Card, Field, LinkText, LoadState, Mu, Pill, Row, Screen, Sheet, T, toast } from "@/components/ui";
import { C } from "@/components/theme";

interface IntroScan {
  id: string;
  at: string;
  source: "scan" | "curator";
  code: string;
  client: string;
  phone: string;
  email: string;
  need: string;
  status: "new" | "contacted" | "request" | "closed";
  requestRef: string;
  bookingsLeft?: number;
}

/** Introduce a client (Patrons): send a client's contact to the desk; the introduction is credited to you. */
export default function Introductions() {
  useTheme();
  const { data, error, loading, reload, refreshing, onRefresh } = useLoad<{
    code: string;
    scans: IntroScan[];
    rule?: { window?: number; rescan?: string; goesTo?: string; windowText?: string };
  }>(() => api.curator.introductions(), []);
  const [open, setOpen] = useState(false);
  if (!data) {
    if (error && /Founding|Patron/i.test(error))
      return (
        <Screen>
          <Card>
            <T>Introductions are for Patrons.</T>
          </Card>
        </Screen>
      );
    return (
      <Screen>
        <LoadState loading={loading} error={error} onRetry={() => reload()} />
      </Screen>
    );
  }
  const outcome = (s: IntroScan) =>
    s.status === "new" ? (
      <Pill tone="warn">{s.source === "scan" ? "Scanned · desk to call" : "Introduced · desk to call"}</Pill>
    ) : s.status === "contacted" ? (
      <Pill tone="inf">Contacted</Pill>
    ) : s.status === "request" ? (
      <Pill tone="ok">Request made</Pill>
    ) : (
      <Pill tone="gr">Closed</Pill>
    );
  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <GradientButton title="Introduce a client" icon="plus" onPress={() => setOpen(true)} style={{ marginBottom: 10 }} />
      {/* The rules agreed with you, as the desk set them */}
      <Card title="Introduction rules">
        <Row first label={<Mu>Commission window</Mu>} value={data.rule?.windowText || `First ${data.rule?.window || 3} bookings per introduced client`} />
        <Row label={<Mu>Rescan</Mu>} value={data.rule?.rescan || `Starts a fresh ${data.rule?.window || 3}`} />
        <Row label={<Mu>Requests go to</Mu>} value={data.rule?.goesTo === "The desk" || !data.rule?.goesTo ? "The OrbAero Desk" : data.rule.goesTo} />
      </Card>
      <Card title="Card scans and introductions">
        {data.scans.length === 0 ? <Mu>No scans or introductions yet.</Mu> : null}
        {data.scans.map((s, i) => (
          <View key={s.id} style={{ borderTopWidth: i === 0 ? 0 : 1, borderTopColor: C.line, paddingVertical: 10, gap: 4 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <T bold>{s.client}</T>
              <Mu>{whenText(s.at)}</Mu>
            </View>
            <Mu>{[s.phone, s.email, s.need ? `“${s.need}”` : ""].filter(Boolean).join(" · ")}</Mu>
            {outcome(s)}
            <Mu>
              {s.requestRef || s.code || "—"} · {s.bookingsLeft ?? 0} of {(s as any).windowBookings ?? data.rule?.window ?? 3} bookings left
            </Mu>
          </View>
        ))}
      </Card>
      <IntroduceSheet
        visible={open}
        onClose={() => setOpen(false)}
        onDone={() => {
          setOpen(false);
          reload("silent");
        }}
      />
    </Screen>
  );
}

function IntroduceSheet({ visible, onClose, onDone }: { visible: boolean; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [need, setNeed] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!name.trim()) return toast("Enter the client’s name.", "error");
    if (!phone.trim() && !email.trim()) return toast("Enter a phone number or an email.", "error");
    setBusy(true);
    try {
      await api.curator.introduce({ name: name.trim(), phone: phone.trim(), email: email.trim(), need: need.trim() });
      toast("Sent to the desk. They contact your client within the hour; you are credited for their bookings under your introduction rules.");
      setName("");
      setPhone("");
      setEmail("");
      setNeed("");
      onDone();
    } catch (err: any) {
      toast(err?.message || "Could not send.", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} title="Introduce a client" onClose={onClose} footer={<GradientButton title={busy ? "Sending…" : "Send to the desk"} onPress={send} disabled={busy} busy={busy} />}>
      <Field label="Client name" value={name} onChangeText={setName} autoCapitalize="words" />
      <PhoneField label="Phone or WhatsApp" value={phone} onChange={setPhone} />
      <Field label="Email (optional)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
      <Field label="What do they need? (optional)" value={need} onChangeText={setNeed} placeholder="Lagos to London, early December" />
    </Sheet>
  );
}
