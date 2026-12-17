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
import { shareDataUrl, pickFile, takePhoto, type PickedFile } from "@/lib/files";
import { isEmail, money, when, type Ref } from "@/lib/format";
import { Actions, Button, Card, Field, GradientButton, Label, LinkText, Mu, Notice, Pill, PillButton, Row, Sheet, T, confirm, toast } from "./ui";
import { useTheme } from "@/theme/ThemeProvider";
import { F } from "@/theme/typography";
import { NameFields } from "./fields";
import { C } from "./theme";
import { AircraftPhoto } from "./AircraftPhoto";
import { optionPhoto, optionSpecs, optionTitle, type QuoteOption } from "@/lib/quoteTypes";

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

/** A message: the Curator's in gold on the right, the Desk's on the surface on the left. */
export function Bubble({ mine, who, at, text, tag, onTag }: { mine: boolean; who: string; at: string; text: string; tag?: string; onTag?: () => void }) {
  const { p } = useTheme();
  return (
    <View style={{ alignItems: mine ? "flex-end" : "flex-start", marginVertical: 5 }}>
      <View
        style={{
          maxWidth: "80%",
          borderRadius: 18,
          borderBottomRightRadius: mine ? 4 : 18,
          borderBottomLeftRadius: mine ? 18 : 4,
          paddingHorizontal: 14,
          paddingVertical: 10,
          backgroundColor: mine ? p.gold : p.bubbleDesk,
          borderWidth: mine ? 0 : 1,
          borderColor: p.border
        }}
      >
        {tag ? (
          <Text onPress={onTag} style={{ alignSelf: "flex-start", fontFamily: F.mono500, fontSize: 10, color: mine ? p.onGold : p.textMuted, opacity: 0.8, marginBottom: 4 }}>
            {tag}
          </Text>
        ) : null}
        <Text style={{ fontFamily: F.body500, fontSize: 14, lineHeight: 20, color: mine ? p.onGold : p.text }}>{text}</Text>
        <Text style={{ fontFamily: F.body500, fontSize: 10, color: mine ? p.onGold : p.textMuted, opacity: 0.7, marginTop: 3, textAlign: mine ? "right" : "left" }}>
          {mine ? when(at) : `${who} · ${when(at)}`}
        </Text>
      </View>
    </View>
  );
}

/** "Message desk": opens this request's or trip's conversation with the desk */
export function MessageDeskLink({ threadKey, unread, label = "Message desk" }: { threadKey: string; unread?: number; label?: string }) {
  return <PillButton title={unread ? `${label} · ${unread}` : label} icon="message" onPress={() => router.push(`/conversation/${encodeURIComponent(threadKey)}`)} />;
}

/* ───────────── confirm a quote ───────────── */

/**
 * "Client accepts". For a quote with several aircraft options it first asks which option the client chose
 * (photo, aircraft and client price of each), so the desk rechecks the right aircraft.
 */
export function ConfirmQuoteButton({ quoteId, refLabel, onDone, small }: { quoteId: string; refLabel: string; onDone?: () => void; small?: boolean }) {
  const { p } = useTheme();
  const [busy, setBusy] = useState(false);
  const [options, setOptions] = useState<QuoteOption[] | null>(null);
  const [pick, setPick] = useState<string>("");
  const [optionQuoteId, setOptionQuoteId] = useState(quoteId);

  const sendSingle = async () => {
    if (!(await confirm(`Your client accepts ${refLabel}? The request moves to the availability check: the desk confirms the aircraft with the operator, then the charter agreement follows.`, { title: "Client accepts", ok: "Yes, client accepts" }))) return;
    setBusy(true);
    try {
      await api.curator.confirmQuote(quoteId);
      toast(`${refLabel} accepted. The desk is checking availability; the charter agreement follows.`);
      onDone?.();
    } catch (err: any) {
      toast(err?.message || "The quote could not be confirmed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const go = async () => {
    if (busy) return;
    setBusy(true);
    let list: QuoteOption[] = [];
    try {
      const res = await api.curator.quote(quoteId);
      const q = res?.data;
      if (q?.id) setOptionQuoteId(String(q.id));
      if (q?.kind === "options" && Array.isArray(q.options)) list = (q.options as QuoteOption[]).filter((o) => !o.closed);
    } catch {
      // Could not read the quote: confirm it as one quote, as before
    }
    setBusy(false);
    if (list.length > 1) {
      setPick((list.find((o) => o.recommended) || list[0]).letter);
      setOptions(list);
      return;
    }
    if (list.length === 1) {
      setPick(list[0].letter);
      setOptions(list);
      return;
    }
    await sendSingle();
  };

  const sendOption = async () => {
    if (!pick || busy) return;
    setBusy(true);
    try {
      const res = await api.curator.confirmQuote(optionQuoteId, pick);
      toast(`Option ${pick} of ${refLabel} accepted. The desk is checking availability; the charter agreement follows.`);
      setOptions(null);
      onDone?.();
      if (res?.data?.id && String(res.data.id) !== optionQuoteId) router.push(`/quotes/${encodeURIComponent(String(res.data.id))}`);
    } catch (err: any) {
      toast(err?.message || "The choice could not be sent.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {small ? (
        <Button title={busy ? "Sending…" : "Client accepts"} variant="gold" small onPress={go} disabled={busy} />
      ) : (
        <GradientButton title={busy ? "Sending…" : "Client accepts"} compact onPress={go} disabled={busy} busy={busy} />
      )}
      <Sheet
        visible={Boolean(options)}
        title={`Which option did your client choose? · ${refLabel}`}
        onClose={() => !busy && setOptions(null)}
        footer={<GradientButton title={busy ? "Sending…" : pick ? `Client accepts option ${pick}` : "Choose an option"} onPress={sendOption} disabled={!pick || busy} busy={busy} />}
      >
        <Mu style={{ marginBottom: 12 }}>The desk rechecks that aircraft with the operator, then the charter agreement follows. The other options close.</Mu>
        {(options || []).map((o) => {
          const on = pick === o.letter;
          return (
            <Pressable
              key={o.letter}
              onPress={() => setPick(o.letter)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`Option ${o.letter}, ${optionTitle(o)}, ${money(o.clientTotal, o.currency, 2)}`}
              style={{ flexDirection: "row", gap: 12, alignItems: "center", padding: 10, marginBottom: 10, borderRadius: 16, borderWidth: on ? 2 : 1, borderColor: on ? p.gold : p.border, backgroundColor: p.surface }}
            >
              <AircraftPhoto uri={optionPhoto(o)} name={o.aircraft} height={64} radius={10} compact style={{ width: 92 }} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text style={{ fontFamily: F.body700, fontSize: 14, color: p.text }}>Option {o.letter}</Text>
                  {o.recommended ? <Pill tone="gold">Recommended</Pill> : null}
                </View>
                <Text style={{ fontFamily: F.body600, fontSize: 13, color: p.text, marginTop: 2 }} numberOfLines={2}>
                  {optionTitle(o)}
                </Text>
                <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted }} numberOfLines={2}>
                  {optionSpecs(o)}
                </Text>
                <Text style={{ fontFamily: F.mono700, fontSize: 14, color: p.goldText, marginTop: 4 }}>{money(o.clientTotal, o.currency, 2)}</Text>
              </View>
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? p.gold : p.border, alignItems: "center", justifyContent: "center" }}>
                {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: p.gold }} /> : null}
              </View>
            </Pressable>
          );
        })}
      </Sheet>
    </>
  );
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
  const shoot = async () => {
    try {
      const f = await takePhoto({ maxBytes: 6 * 1024 * 1024, name: "signed-agreement" });
      if (f) setFile(f);
    } catch (err: any) {
      toast(err?.message || "The photo could not be taken.", "error");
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
      footer={<GradientButton title={busy ? "Sending…" : "Send to the desk"} onPress={send} disabled={!file || !signerName.trim() || busy} busy={busy} />}
    >
      <Mu style={{ marginBottom: 12 }}>Upload the charter agreement your client signed. The desk checks it, confirms it and books the trip; it then moves to My trips.</Mu>
      <Label>Signed agreement (PDF or photo, up to 6 MB)</Label>
      {file ? (
        <View style={{ borderWidth: 1.5, borderStyle: "dashed", borderColor: C.gold, borderRadius: 16, padding: 16, marginBottom: 10 }}>
          <T>{file.name}</T>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}>
        <Button title="Take a photo" icon="camera" onPress={shoot} style={{ flex: 1 }} />
        <Button title={file ? "Choose another file" : "Choose a file"} icon="upload" onPress={choose} style={{ flex: 1 }} />
      </View>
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

/**
 * A client document (quotation, charter agreement, invoice, flight brief) exactly as the web portal makes it:
 * the portal's document page for phones opens in the app; share: true makes the PDF and opens the share sheet.
 */
export type ClientDocType = "quotation" | "charter_agreement" | "invoice" | "flight_brief";
export function openDocumentPage(
  bookingId: string,
  docType: ClientDocType,
  title: string,
  opts: { share?: boolean; invoice?: { number: string; amount: number } } = {}
) {
  const q = new URLSearchParams({ type: docType });
  if (opts.share) q.set("share", "1");
  if (opts.invoice && opts.invoice.number) {
    q.set("inv", opts.invoice.number);
    q.set("amt", String(opts.invoice.amount || 0));
  }
  openPortalDocument(`/m/doc/${encodeURIComponent(bookingId)}?${q.toString()}`, title);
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
