/**
 * Curator pieces used on several screens: the conversation with the desk, confirming a quote, uploading the
 * signed agreement, the charter agreement card, the mark-up breakdown and opening stored files.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import { router } from "expo-router";
import { api } from "@/lib/api";
import { webLink } from "@/lib/config";
import { emit } from "@/lib/events";
import { shareDataUrl, pickFile, type PickedFile } from "@/lib/files";
import { isEmail, money, when, type Ref } from "@/lib/format";
import { Actions, Button, Card, Field, Label, LinkText, Mu, Notice, Pill, Row, Sheet, T, confirm, toast } from "./ui";
import { NameFields } from "./fields";
import { C } from "./theme";

/* ───────────── conversation with the desk ───────────── */

interface ThreadMessage {
  id: string;
  from: string;
  fromDesk: boolean;
  text: string;
  at: string;
}

/** The messages with the desk about one request or trip, and a reply box (the web portal's DeskThread) */
export function DeskThread({ threadKey }: { threadKey: string }) {
  const [data, setData] = useState<{ messages: ThreadMessage[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const seen = useRef(-1);

  const load = useCallback(
    async (quiet = false) => {
      try {
        const res = await api.curator.thread(threadKey);
        setData(res.data);
        setError(null);
        const n = Array.isArray(res.data?.messages) ? res.data.messages.length : 0;
        if (n !== seen.current) {
          seen.current = n;
          emit("messages-changed");
        }
      } catch (err: any) {
        if (!quiet) setError(err?.message || "The conversation could not be loaded.");
      }
    },
    [threadKey]
  );

  useEffect(() => {
    setData(null);
    seen.current = -1;
    load();
    const t = setInterval(() => load(true), 20000);
    return () => clearInterval(t);
  }, [load]);

  const send = async () => {
    const msg = text.trim();
    if (!msg || sending) return;
    setSending(true);
    try {
      await api.curator.sendThread(threadKey, msg);
      setText("");
      await load(true);
    } catch (err: any) {
      toast(err?.message || "The message could not be sent.", "error");
    } finally {
      setSending(false);
    }
  };

  if (error && !data)
    return (
      <View>
        <T style={{ color: C.red }}>{error}</T>
        <LinkText onPress={() => load()}>Try again</LinkText>
      </View>
    );
  return (
    <View>
      {!data ? <Mu>Loading…</Mu> : null}
      {data && data.messages.length === 0 ? <Mu>No messages yet. Write to the desk below; the reply shows here.</Mu> : null}
      {data?.messages.map((m) => <Bubble key={m.id} mine={!m.fromDesk} who={m.fromDesk ? `${m.from || "Desk"} · desk` : "You"} at={m.at} text={m.text} />)}
      <Field value={text} onChangeText={setText} multiline rows={3} placeholder="Write to the desk…" style={{ marginTop: 10 }} />
      <Actions style={{ justifyContent: "flex-end" }}>
        <Button title={sending ? "Sending…" : "Send"} variant="primary" onPress={send} disabled={sending || !text.trim()} />
      </Actions>
    </View>
  );
}

export function Bubble({ mine, who, at, text, tag, onTag }: { mine: boolean; who: string; at: string; text: string; tag?: string; onTag?: () => void }) {
  return (
    <View style={{ alignItems: mine ? "flex-end" : "flex-start", marginVertical: 4 }}>
      <View
        style={{
          maxWidth: "88%",
          borderRadius: 12,
          paddingHorizontal: 12,
          paddingVertical: 8,
          backgroundColor: mine ? C.goldTint : C.white,
          borderWidth: 1,
          borderColor: mine ? "#e6d3a6" : C.line
        }}
      >
        {tag ? (
          <Text onPress={onTag} style={{ alignSelf: "flex-start", fontSize: 12, color: C.sub, backgroundColor: C.greyTint, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 1, marginBottom: 4, overflow: "hidden" }}>
            {tag}
          </Text>
        ) : null}
        <T>{text}</T>
        <Mu style={{ marginTop: 3 }}>
          {who} · {when(at)}
        </Mu>
      </View>
    </View>
  );
}

/** "Message desk": opens the Inbox on this request, quote or trip (as the web portal does) */
export function MessageDeskLink({ threadKey, unread, label = "Message desk" }: { threadKey: string; unread?: number; label?: string }) {
  return (
    <Pressable onPress={() => router.push(`/inbox?about=${encodeURIComponent(threadKey)}`)} style={{ flexDirection: "row", alignItems: "center", gap: 6 }} hitSlop={6}>
      <Text style={{ color: C.blue, textDecorationLine: "underline", fontSize: 15 }}>{label}</Text>
      {unread ? (
        <View style={{ backgroundColor: C.gold, borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 }}>
          <Text style={{ color: C.white, fontSize: 12, fontWeight: "700" }}>{unread}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/* ───────────── confirm a quote ───────────── */

export function ConfirmQuoteButton({ quoteId, refLabel, onDone, small }: { quoteId: string; refLabel: string; onDone?: () => void; small?: boolean }) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (busy) return;
    if (!(await confirm(`Confirm ${refLabel}? The desk is told the client agrees and prepares the charter agreement.`, { title: "Client agrees", ok: "Yes, confirm" }))) return;
    setBusy(true);
    try {
      await api.curator.confirmQuote(quoteId);
      toast(`${refLabel} confirmed. The desk will send the charter agreement.`);
      onDone?.();
    } catch (err: any) {
      toast(err?.message || "The quote could not be confirmed.", "error");
    } finally {
      setBusy(false);
    }
  };
  return <Button title={busy ? "Confirming…" : "Confirm"} variant="gold" small={small} onPress={go} disabled={busy} />;
}

/* ───────────── upload the signed agreement ───────────── */

export function UploadSignedSheet({
  visible,
  target,
  refLabel,
  defaultSigner = "",
  onClose,
  onDone
}: {
  visible: boolean;
  target: { quoteId?: string; requestId?: string };
  refLabel: string;
  defaultSigner?: string;
  onClose: () => void;
  onDone?: () => void;
}) {
  const [file, setFile] = useState<PickedFile | null>(null);
  const [signerName, setSignerName] = useState(defaultSigner);
  const [signerPosition, setSignerPosition] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) {
      setFile(null);
      setSignerName(defaultSigner);
      setSignerPosition("");
    }
  }, [visible, defaultSigner]);
  const choose = async () => {
    try {
      const f = await pickFile({ types: ["application/pdf", "image/png", "image/jpeg"], maxBytes: 6 * 1024 * 1024 });
      if (f) setFile(f);
    } catch (err: any) {
      toast(err?.message || "The file could not be read.", "error");
    }
  };
  const send = async () => {
    if (!file || !signerName.trim() || busy) return;
    setBusy(true);
    try {
      await api.curator.uploadSignedAgreement(target, { file: file.dataUrl, fileName: file.name, signerName: signerName.trim(), signerPosition: signerPosition.trim() });
      toast(`Signed ${refLabel} sent to the desk. They confirm it and book the trip.`);
      onDone?.();
      onClose();
    } catch (err: any) {
      toast(err?.message || "The signed agreement could not be uploaded.", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      visible={visible}
      title={`Upload signed agreement · ${refLabel}`}
      onClose={onClose}
      footer={<Button title={busy ? "Sending…" : "Send to the desk"} variant="primary" onPress={send} disabled={!file || !signerName.trim() || busy} full />}
    >
      <Mu style={{ marginBottom: 12 }}>Upload the charter agreement your client signed. The desk checks it, confirms it and books the trip; it then moves to My trips.</Mu>
      <Label>Signed agreement (PDF or image, up to 6 MB)</Label>
      <Pressable onPress={choose} style={{ borderWidth: 1, borderStyle: "dashed", borderColor: C.line, borderRadius: 8, padding: 16, marginBottom: 12, backgroundColor: C.white }}>
        <T style={{ color: file ? C.ink : C.mute }}>{file ? file.name : "Choose the file…"}</T>
      </Pressable>
      <NameFields value={signerName} onChange={setSignerName} labels={["Signed by · first name", "Middle name", "Last name"]} />
      <Field label="Position" value={signerPosition} onChangeText={setSignerPosition} />
    </Sheet>
  );
}

/* ───────────── stored files ───────────── */

/** Opens a stored file of a quote or trip (signed copy uploaded, signed agreement, signature certificate). */
export async function openCuratorFile(id: string, kind: "agreement" | "certificate" | "signed_upload") {
  try {
    const res = await api.curator.tripFile(id, kind);
    await shareDataUrl(res.data.dataUrl, res.data.fileName);
  } catch (err: any) {
    toast(err?.message || "The file could not be opened.", "error");
  }
}

/** Generated documents (quote, agreement, invoice, credit note, flight brief) open in the web portal's document viewer */
export function openPortalDocument(path: string, title: string) {
  router.push({ pathname: "/web", params: { path, title } });
}

/* ───────────── charter agreement card ───────────── */

export interface CuratorAgreement {
  ref: string;
  bookingId: string;
  sentAt: string;
  state: "awaiting" | "signed_uploaded" | "signed";
  signPath: string | null;
  clientEmail: string;
  signer: string;
  linkSentAt: string | null;
  linkSentTo: string;
  rejected: { at: string; reason: string } | null;
}

export function AgreementCard({ quoteId, agreement, onOpenPdf, onChanged }: { quoteId: string; agreement: CuratorAgreement; onOpenPdf: () => void; onChanged: () => void }) {
  const [email, setEmail] = useState(agreement.clientEmail || agreement.linkSentTo || "");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ to: string; at: string } | null>(agreement.linkSentAt ? { to: agreement.linkSentTo, at: agreement.linkSentAt } : null);
  const [uploading, setUploading] = useState(false);
  const url = agreement.signPath ? webLink(agreement.signPath) : "";
  const open = agreement.state === "awaiting";
  const send = async () => {
    if (!isEmail(email)) return toast("Enter the client's email address.", "error");
    setSending(true);
    try {
      const r = await api.curator.sendSignLink(quoteId, email.trim(), note.trim());
      setSent({ to: r.data.sentTo, at: r.data.sentAt });
      setNote("");
      toast(`Signing link emailed to ${r.data.sentTo}.`);
    } catch (err: any) {
      toast(err?.message || "The signing link could not be sent.", "error");
    } finally {
      setSending(false);
    }
  };
  const copy = async () => {
    if (!url) return toast("Set the web portal address in Server settings to copy the link.", "error");
    await Clipboard.setStringAsync(url);
    toast("Signing link copied.");
  };
  return (
    <Card
      title="Charter agreement"
      right={
        agreement.state === "signed" ? <Pill tone="ok">Signed · booked</Pill> : agreement.state === "signed_uploaded" ? <Pill tone="warn">Signed · desk confirming</Pill> : <Pill tone="inf">Waiting for signature</Pill>
      }
    >
      <Row first label={<T>{agreement.ref} · sent by the desk {when(agreement.sentAt)}</T>} value={<Button title="Open" small onPress={onOpenPdf} />} />
      {agreement.rejected ? (
        <Notice tone="warn">
          <T>
            <Text style={{ fontWeight: "700" }}>Signed copy sent back {when(agreement.rejected.at)}.</Text> {agreement.rejected.reason}
          </T>
        </Notice>
      ) : null}
      {open && agreement.signPath ? (
        <View>
          <Row
            label="Client signing page"
            value={
              <Actions>
                {url ? <LinkText onPress={() => WebBrowser.openBrowserAsync(url)}>Open</LinkText> : null}
                <LinkText onPress={copy}>Copy link</LinkText>
              </Actions>
            }
          />
          <Field label="Send the signing link to the client" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="client@email.com" />
          <Field value={note} onChangeText={setNote} multiline rows={2} placeholder="Personal note (optional)" />
          <Button title={sending ? "Sending…" : sent ? "Send again" : "Send"} variant="primary" onPress={send} disabled={sending || !email.trim()} />
          <Mu style={{ marginTop: 6 }}>
            {sent ? `Sent to ${sent.to} · ${when(sent.at)}. ` : ""}
            The client reads the agreement, receives a one-time code by email and signs. The desk then confirms the signed agreement and books the trip.
          </Mu>
          <Row label={<Mu>Client signed on paper?</Mu>} value={<Button title="Upload signed copy" small onPress={() => setUploading(true)} />} />
        </View>
      ) : null}
      <UploadSignedSheet
        visible={uploading}
        target={{ quoteId }}
        refLabel={agreement.ref}
        defaultSigner={agreement.signer}
        onClose={() => setUploading(false)}
        onDone={() => {
          setUploading(false);
          onChanged();
        }}
      />
    </Card>
  );
}

/* ───────────── mark-up breakdown ───────────── */

export interface BreakdownRow {
  item: string;
  desk: number;
  markup: number | null;
}

export function BreakdownTable({ rows, currency = "EUR", total }: { rows: BreakdownRow[]; currency?: string; total?: number }) {
  const sum = total ?? rows.reduce((a, r) => a + (Number(r.markup) || 0), 0);
  return (
    <View>
      {rows.map((r, i) => (
        <Row
          key={r.item}
          first={i === 0}
          align="flex-start"
          label={
            <View>
              <T>{r.item}</T>
              <Mu>Desk price {money(r.desk, currency, 2)}</Mu>
            </View>
          }
          value={
            r.markup === null || r.markup === undefined ? (
              <Mu style={{ textAlign: "right" }}>No mark-up · priced by the desk</Mu>
            ) : (
              <View style={{ alignItems: "flex-end" }}>
                <T>{money(r.markup, currency, 2)}</T>
                <Mu>{r.desk > 0 ? Math.round((Number(r.markup) / r.desk) * 1000) / 10 : 0} %</Mu>
              </View>
            )
          }
        />
      ))}
      <Row label={<T bold>Your mark-up, total</T>} value={<T bold>{money(sum, currency, 2)}</T>} />
      <Mu>Desk price = client price before your mark-up. Taxes are outside the breakdown.</Mu>
    </View>
  );
}

/** Shows a document number as plain text for headings and messages */
export const refLabel = (r?: Ref | null) => (r && r.token ? `${r.prefix ? `${r.prefix}-` : ""}${r.token}${r.suffix || ""}` : "");
