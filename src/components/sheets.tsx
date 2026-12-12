/**
 * Shared sheets: the full-screen airport search (input pinned at the top so the keyboard never covers results)
 * and the share sheet (WhatsApp, Email, Copy link, More, with Secure link / PDF file).
 */
import React, { useEffect, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, Share, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useTheme } from "@/theme/ThemeProvider";
import { F } from "@/theme/typography";
import { airportByIcao, loadAirportDirectory, searchAirports, type Airport } from "@/lib/airports";
import { Icon } from "./icons";
import { Mu, SearchInput, SegmentedControl, Sheet, Spinner, toast } from "./ui";

/* ───────────── airport search ───────────── */

export function AirportSearchSheet({
  visible,
  title,
  onClose,
  onPick
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  onPick: (icao: string, airport?: Airport) => void;
}) {
  const { p } = useTheme();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Airport[]>([]);
  const [busy, setBusy] = useState(false);
  const seqRef = useRef(0);
  useEffect(() => {
    loadAirportDirectory();
  }, []);
  useEffect(() => {
    if (!visible) {
      setQ("");
      setResults([]);
    }
  }, [visible]);
  useEffect(() => {
    if (!visible) return;
    const n = ++seqRef.current;
    if (q.trim().length < 2) {
      setResults([]);
      setBusy(false);
      return;
    }
    setBusy(true);
    const t = setTimeout(() => {
      searchAirports(q, 14)
        .then((r) => n === seqRef.current && setResults(r))
        .finally(() => n === seqRef.current && setBusy(false));
    }, 180);
    return () => clearTimeout(t);
  }, [q, visible]);
  const typed = q.trim().toUpperCase();
  const pick = (icao: string, a?: Airport) => {
    onPick(icao, a);
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} full scroll={false} hideHeader>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 }}>
        <SearchInput value={q} onChangeText={setQ} placeholder={title} autoFocus gold style={{ flex: 1 }} />
        <Pressable onPress={onClose} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 4 }}>
          <Text style={{ fontFamily: F.body600, fontSize: 14, color: p.textMuted }}>Cancel</Text>
        </Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6, paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
        {busy ? (
          <View style={{ paddingVertical: 10 }}>
            <Spinner />
          </View>
        ) : null}
        {results.map((a) => (
          <Pressable
            key={a.icao}
            onPress={() => pick(a.icao, a)}
            accessibilityRole="button"
            accessibilityLabel={`${a.city || a.name}, ${a.name}, ${a.icao}`}
            style={({ pressed }) => [{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 12, borderRadius: 16, backgroundColor: p.surface }, pressed && { opacity: 0.7 }]}
          >
            <Text style={{ fontFamily: F.sora700, fontSize: 17, color: p.goldText, minWidth: 64 }} numberOfLines={1}>
              {a.icao}
            </Text>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: F.body600, fontSize: 14, color: p.text }} numberOfLines={1}>
                {(a.city || a.name || "").split(/[\/,(]/)[0].trim()}
              </Text>
              <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }} numberOfLines={1}>
                {[a.name, a.country].filter(Boolean).join(" · ")}
              </Text>
            </View>
          </Pressable>
        ))}
        {!busy && q.trim().length >= 2 && results.length === 0 ? <Mu style={{ padding: 8 }}>No airport found.</Mu> : null}
        {q.trim().length < 2 ? <Mu style={{ padding: 8 }}>Type a city, an airport name or its ICAO code.</Mu> : null}
        {/^[A-Z0-9]{4}$/.test(typed) && !results.some((a) => a.icao === typed) ? (
          <Pressable onPress={() => pick(typed)} accessibilityRole="button" style={{ minHeight: 52, justifyContent: "center", paddingHorizontal: 12, borderRadius: 16, backgroundColor: p.surface2 }}>
            <Text style={{ fontFamily: F.body600, fontSize: 14, color: p.text }}>Use the code {typed}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

/** "Lagos" for a picked code (empty until the directory knows it). */
export const cityOf = (icao: string) => {
  const a = airportByIcao(icao);
  return a ? (a.city || a.name || "").split(/[\/,(]/)[0].trim() : "";
};

/* ───────────── share sheet ───────────── */

export type ShareFormat = "link" | "pdf";

export interface ShareSpec {
  title: string;
  reference?: string;
  /** One line about what happened to it ("Sent 12 Dec · not paid yet"). */
  activity?: string;
  /** The message that goes with the link (the link is added at the end). */
  message: string;
  /** Returns the secure link, or null if none can be made. */
  getLink?: () => Promise<string | null>;
  /** Shares the PDF file through the phone's share menu. */
  sharePdf?: () => Promise<void>;
  /** WhatsApp number to open a chat with (digits), if known. */
  whatsapp?: string;
  email?: string;
  preview?: React.ReactNode;
  /** Formats offered; defaults to both. */
  formats?: ShareFormat[];
  /** When no link can be made, send the message on its own instead of stopping. */
  textOnlyFallback?: boolean;
}

export function ShareSheet({ visible, onClose, spec }: { visible: boolean; onClose: () => void; spec: ShareSpec | null }) {
  const { p } = useTheme();
  const formats = spec?.formats || ([spec?.getLink || spec?.textOnlyFallback ? "link" : null, spec?.sharePdf ? "pdf" : null].filter(Boolean) as ShareFormat[]);
  const [fmt, setFmt] = useState<ShareFormat>(formats[0] || "link");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) setFmt(formats[0] || "link");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  if (!spec) return null;

  const link = async (): Promise<string | null> => {
    if (!spec.getLink) return spec.textOnlyFallback ? "" : null;
    const url = await spec.getLink();
    if (!url && !spec.textOnlyFallback) toast("A secure link could not be made for this document.", "error");
    return url || (spec.textOnlyFallback ? "" : null);
  };
  const run = async (channel: "whatsapp" | "email" | "copy" | "more") => {
    if (busy) return;
    setBusy(true);
    try {
      if (fmt === "pdf" && spec.sharePdf) {
        if (channel === "copy") {
          toast("A PDF file cannot be copied. Use Secure link, or share the file.", "error");
          return;
        }
        await spec.sharePdf();
        return;
      }
      const url = await link();
      if (url === null) return;
      const text = `${spec.message}${url ? `\n${url}` : ""}`.trim();
      if (channel === "copy") {
        await Clipboard.setStringAsync(url || text);
        toast(url ? "Link copied." : "Message copied.");
      } else if (channel === "whatsapp") {
        const phone = String(spec.whatsapp || "").replace(/[^\d]/g, "");
        const wa = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
        await Linking.openURL(wa);
      } else if (channel === "email") {
        const mail = `mailto:${encodeURIComponent(spec.email || "")}?subject=${encodeURIComponent(spec.title)}&body=${encodeURIComponent(text)}`;
        await Linking.openURL(mail);
      } else {
        await Share.share({ message: text, title: spec.title });
      }
    } catch (err: any) {
      toast(err?.message || "Could not share.", "error");
    } finally {
      setBusy(false);
    }
  };
  const channels: { key: "whatsapp" | "email" | "copy" | "more"; label: string; mark: React.ReactNode; bg: string }[] = [
    { key: "whatsapp", label: "WhatsApp", mark: <Text style={{ fontFamily: F.body700, fontSize: 15, color: "#06210F" }}>WA</Text>, bg: "#25D366" },
    { key: "email", label: "Email", mark: <Icon name="mail" size={20} color={p.sky} strokeWidth={2} />, bg: p.surface2 },
    { key: "copy", label: "Copy link", mark: <Icon name="copy" size={20} color={p.gold} strokeWidth={2} />, bg: p.surface2 },
    { key: "more", label: "More", mark: <Icon name="more" size={22} color={p.text} />, bg: p.surface2 }
  ];
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={
        <View>
          <Text style={{ fontFamily: F.sora600, fontSize: 17, color: p.text }} numberOfLines={1}>
            {spec.title}
          </Text>
          {spec.reference ? <Text style={{ fontFamily: F.mono500, fontSize: 11, color: p.textMuted, marginTop: 2 }}>{spec.reference}</Text> : null}
        </View>
      }
    >
      {spec.preview ? <View style={{ alignItems: "center", marginBottom: 12 }}>{spec.preview}</View> : null}
      {spec.activity ? <Text style={{ textAlign: "center", fontFamily: F.body500, fontSize: 12, color: p.textMuted, marginBottom: 14 }}>{spec.activity}</Text> : null}
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}>
        {channels.map((c) => (
          <Pressable
            key={c.key}
            onPress={() => run(c.key)}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={`Share by ${c.label}`}
            style={({ pressed }) => [{ flex: 1, minHeight: 76, alignItems: "center", gap: 6 }, (pressed || busy) && { opacity: 0.6 }]}
          >
            <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: c.bg, alignItems: "center", justifyContent: "center" }}>{c.mark}</View>
            <Text style={{ fontFamily: F.body600, fontSize: 11, color: p.text }}>{c.label}</Text>
          </Pressable>
        ))}
      </View>
      {formats.length > 1 ? (
        <SegmentedControl
          soft
          height={40}
          value={fmt}
          onChange={setFmt}
          options={[
            { value: "link", label: "Secure link" },
            { value: "pdf", label: "PDF file" }
          ]}
        />
      ) : null}
      <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted, textAlign: "center", marginTop: 10 }}>
        {fmt === "link" ? "A secure link can be withdrawn, expires with the trip and always shows the latest version." : "The PDF carries your name and today's date."}
      </Text>
    </Sheet>
  );
}
