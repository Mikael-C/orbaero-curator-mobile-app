import React, { useState } from "react";
import { View } from "react-native";
import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import { api } from "@/lib/api";
import { webLink } from "@/lib/config";
import { when as whenText } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { Actions, Button, Card, Field, LinkText, LoadState, Mu, Pill, Row, Screen, Sheet, T, toast } from "@/components/ui";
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

/** Introductions for Founding Curators (web: CuratorIntroView + IntroCards): card and code, rule, scans. */
export default function Introductions() {
  const { data, error, loading, reload, refreshing, onRefresh } = useLoad<{ code: string; scans: IntroScan[] }>(() => api.curator.introductions(), []);
  const [open, setOpen] = useState(false);
  if (!data) {
    if (error && /Founding/i.test(error))
      return (
        <Screen>
          <Card>
            <T>Introductions are for Founding Curators.</T>
          </Card>
        </Screen>
      );
    return (
      <Screen>
        <LoadState loading={loading} error={error} onRetry={() => reload()} />
      </Screen>
    );
  }
  const link = data.code ? webLink(`/scan/${data.code}`) : "";
  const copy = async () => {
    if (!link) return toast("Set the web portal address in Server settings to copy the scan link.", "error");
    await Clipboard.setStringAsync(link);
    toast("Scan link copied.");
  };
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
      <Actions style={{ marginBottom: 12 }}>
        <Button title="Introduce a client" variant="primary" onPress={() => setOpen(true)} />
        {link ? <Button title="Preview what a client sees" onPress={() => WebBrowser.openBrowserAsync(link)} /> : null}
      </Actions>
      <Card title="Card and code">
        <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
          <View style={{ width: 72, height: 72, borderRadius: 8, borderWidth: 1, borderColor: C.line, backgroundColor: C.nav }} />
          <View style={{ flex: 1 }}>
            <T bold style={{ fontSize: 18 }}>
              {data.code || "—"}
            </T>
            <Mu>Code refreshes after every scan</Mu>
            <Mu>Scan opens the “send me to the desk” page</Mu>
            {data.code ? <LinkText onPress={copy}>Copy scan link</LinkText> : null}
          </View>
        </View>
      </Card>
      <Card title="Introduction rule">
        <Row first label={<Mu>Commission window</Mu>} value="First 3 bookings per introduced client" />
        <Row label={<Mu>Rescan</Mu>} value="Starts a fresh 3" />
        <Row label={<Mu>Requests go to</Mu>} value="The desk (Founding)" />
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
              {s.requestRef || s.code || "—"} · {s.bookingsLeft ?? 0} of 3 bookings left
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
      toast("Sent to the desk. They contact your client within the hour; you are credited for the next 3 bookings.");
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
    <Sheet visible={visible} title="Introduce a client" onClose={onClose} footer={<Button title={busy ? "Sending…" : "Send to the desk"} variant="primary" onPress={send} disabled={busy} full />}>
      <Field label="Client name" value={name} onChangeText={setName} autoCapitalize="words" />
      <Field label="Phone or WhatsApp" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Field label="Email (optional)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
      <Field label="What do they need? (optional)" value={need} onChangeText={setNeed} placeholder="Lagos to London, early December" />
    </Sheet>
  );
}
