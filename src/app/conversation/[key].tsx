import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import { api, type ThreadMessage, type ThreadTopic } from "@/lib/api";
import { emit } from "@/lib/events";
import { dayLabel, money, plural, refText, when } from "@/lib/format";
import { placesOf } from "@/lib/places";
import type { RequestRow, TripRow } from "@/lib/status";
import { buildThreads, quickReplies } from "@/lib/threads";
import { useLoad } from "@/lib/useLoad";
import { useTheme } from "@/theme/ThemeProvider";
import { alpha } from "@/theme/tokens";
import { F } from "@/theme/typography";
import { Bubble } from "@/components/curator";
import { Icon } from "@/components/icons";
import { TypingDots } from "@/components/motion";
import { ErrorBanner, IconButton, PillButton, Skeleton, StatusChip, toast } from "@/components/ui";

type Msg = ThreadMessage & { system?: boolean };
const SHOWN = 12;
const SIGN_URL = /(https?:\/\/[^\s]+\/sign\/[^\s]+)/i;

/** 05 A conversation with the desk about one request or trip (or General). */
export default function Conversation() {
  const { p } = useTheme();
  const insets = useSafeAreaInsets();
  const { key: raw } = useLocalSearchParams<{ key: string }>();
  const wanted = decodeURIComponent(String(raw || "GEN"));
  const [data, setData] = useState<{ key?: string; messages: Msg[]; deskTyping?: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState(false);
  const listRef = useRef<FlatList<Msg>>(null);
  const seen = useRef(-1);

  const inbox = useLoad<{ messages: ThreadMessage[]; topics: ThreadTopic[] }>(() => api.curator.threadAll(), []);
  const reqs = useLoad<{ rows: RequestRow[] }>(() => api.curator.requests(), []);
  const trips = useLoad<TripRow[]>(() => api.curator.trips(), []);

  const load = useCallback(
    async (quiet = false) => {
      try {
        const res = await api.curator.thread(wanted);
        const d = res?.data || {};
        setData({ key: d.key || wanted, messages: Array.isArray(d.messages) ? d.messages : [], deskTyping: Boolean(d.deskTyping) });
        setError(null);
        const n = Array.isArray(d.messages) ? d.messages.length : 0;
        if (n !== seen.current) {
          seen.current = n;
          emit("messages-changed");
        }
      } catch (err: any) {
        if (!quiet) setError(err?.message || "The conversation could not be loaded.");
      }
    },
    [wanted]
  );
  useEffect(() => {
    load();
    const t = setInterval(() => load(true), 15000);
    return () => clearInterval(t);
  }, [load]);

  const key = data?.key || wanted;
  const thread = useMemo(() => {
    const all = buildThreads(inbox.data?.topics || [], inbox.data?.messages || [], reqs.data?.rows || [], trips.data || []);
    return all.find((t) => t.key === key) || all.find((t) => t.key === wanted);
  }, [inbox.data, reqs.data, trips.data, key, wanted]);

  const messages = data?.messages || [];
  const hidden = history ? 0 : Math.max(0, messages.length - SHOWN);
  const shown = messages.slice(hidden);
  useEffect(() => {
    const t = setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 60);
    return () => clearTimeout(t);
  }, [shown.length]);

  const send = async (body: string) => {
    const msg = body.trim();
    if (!msg || sending) return;
    setSending(true);
    try {
      await api.curator.sendThread(key, msg);
      setText("");
      await load(true);
    } catch (err: any) {
      toast(err?.message || "The message could not be sent.", "error");
    } finally {
      setSending(false);
    }
  };

  const ps = placesOf(thread?.route || "");
  const round = ps.length === 3 && ps[0].code === ps[2].code;
  const title = key === "GEN" ? "General" : ps.length ? (round ? `${ps[0].code} ⇄ ${ps[1].code}` : ps.map((x) => x.code).join(" → ")) : thread?.ref || key;
  const subtitle = key === "GEN" ? "Desk · anything not tied to a trip" : ["Desk", thread?.client, thread?.ref].filter(Boolean).join(" · ");
  const trip = thread?.trip;
  const alerts = trip ? [trip.missingPassports > 0 ? `${plural(trip.missingPassports, "passport")} missing` : "", (trip.open || 0) > 0 ? `${money(trip.open, trip.currency)} open` : ""].filter(Boolean) : [];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: p.background }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 12, gap: 12, borderBottomWidth: 1, borderBottomColor: p.border }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <IconButton icon="back" label="Back to inbox" onPress={() => (router.canGoBack() ? router.back() : router.replace("/inbox"))} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: F.sora600, fontSize: 17, color: p.text }} numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
            <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted, marginTop: 1 }} numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
          {thread && key !== "GEN" ? <StatusChip kind={thread.kind}>{thread.status}</StatusChip> : null}
        </View>
        {alerts.length && trip ? (
          <Pressable onPress={() => router.push(`/trips/${encodeURIComponent(trip.token)}`)} accessibilityRole="button" accessibilityLabel={`${alerts.join(", ")}. Open trip`}>
            <LinearGradient colors={[alpha(p.amber, 0.18), alpha(p.gold, 0.08)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 16 }}>
              <Icon name="alert" size={18} color={p.amber} strokeWidth={2} />
              <Text style={{ flex: 1, fontFamily: F.body600, fontSize: 13, color: p.text }}>{alerts.join(" · ")}</Text>
              <Text style={{ fontFamily: F.body700, fontSize: 12, color: p.gold }}>Open trip</Text>
            </LinearGradient>
          </Pressable>
        ) : thread?.request && key !== "GEN" ? (
          <PillButton
            title={`Open ${refText(thread.request.ref)}`}
            tone="muted"
            onPress={() => router.push(thread.request?.requestId ? `/requests/${encodeURIComponent(thread.request.requestId)}` : "/requests")}
            style={{ alignSelf: "flex-start" }}
          />
        ) : null}
      </View>

      {!data ? (
        <View style={{ padding: 16 }}>{error ? <ErrorBanner text={error} onRetry={() => load()} /> : <Skeleton rows={3} height={60} />}</View>
      ) : (
        <FlatList
          ref={listRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 14, gap: 4 }}
          data={shown}
          keyExtractor={(m, i) => `${m.id || i}`}
          ListHeaderComponent={
            hidden > 0 || history ? (
              <Pressable
                onPress={() => setHistory((h) => !h)}
                accessibilityRole="button"
                style={{ alignSelf: "center", minHeight: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: p.divider, justifyContent: "center", marginBottom: 8 }}
              >
                <Text style={{ fontFamily: F.body600, fontSize: 12, color: p.textMuted }}>{history ? "Hide earlier messages" : `Show ${plural(hidden, "earlier message")}`}</Text>
              </Pressable>
            ) : undefined
          }
          renderItem={({ item: m, index }) => {
            const prev = shown[index - 1];
            const newDay = !prev || dayLabel(prev.at) !== dayLabel(m.at);
            return (
              <View>
                {newDay ? <Text style={{ textAlign: "center", fontFamily: F.body600, fontSize: 11, color: p.textMuted, marginVertical: 8 }}>{dayLabel(m.at)}</Text> : null}
                <MessageView m={m} />
              </View>
            );
          }}
          ListFooterComponent={
            data.deskTyping ? (
              <View style={{ alignSelf: "flex-start", paddingHorizontal: 14, paddingVertical: 12, borderRadius: 18, backgroundColor: p.surface, marginTop: 6 }}>
                <TypingDots color={p.textMuted} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={<Text style={{ fontFamily: F.body500, fontSize: 13, color: p.textMuted, textAlign: "center", paddingVertical: 24 }}>No messages yet. Write to the desk below.</Text>}
        />
      )}

      <View style={{ paddingHorizontal: 14, paddingTop: 8, paddingBottom: 10 + insets.bottom, gap: 8, borderTopWidth: 1, borderTopColor: p.border }}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={quickReplies(thread)}
          keyExtractor={(x) => x}
          contentContainerStyle={{ gap: 6 }}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <Pressable
              onPress={() => (item === "Ask for a change" && trip ? router.push(`/trips/${encodeURIComponent(trip.token)}?change=1`) : send(item))}
              accessibilityRole="button"
              style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: alpha(p.gold, 0.35), backgroundColor: alpha(p.gold, 0.1), justifyContent: "center" }}
            >
              <Text style={{ fontFamily: F.body700, fontSize: 12, color: p.goldText }}>{item}</Text>
            </Pressable>
          )}
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 5, paddingLeft: 16, paddingRight: 5, borderRadius: 24, backgroundColor: p.surface, borderWidth: 1, borderColor: p.divider }}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={key === "GEN" ? "Message the desk…" : trip ? "Message about this trip…" : "Message about this request…"}
            placeholderTextColor={p.textMuted}
            multiline
            accessibilityLabel={`Message the desk about ${thread?.ref || "this"}`}
            style={{ flex: 1, minWidth: 0, minHeight: 40, maxHeight: 120, fontFamily: F.body500, fontSize: 14, color: p.text, paddingTop: Platform.OS === "ios" ? 10 : 6 }}
          />
          <Pressable onPress={() => send(text)} disabled={sending || !text.trim()} accessibilityRole="button" accessibilityLabel="Send" style={{ opacity: sending || !text.trim() ? 0.5 : 1 }}>
            <LinearGradient colors={[p.gold, p.amber]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" }}>
              <Icon name="send" size={18} color={p.onGold} strokeWidth={2.2} />
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

/** One message: system events as small notes, signing links as an action card, the rest as bubbles. */
function MessageView({ m }: { m: Msg }) {
  const { p } = useTheme();
  if (m.system) {
    const good = /booked|signed|paid|confirmed/i.test(m.text);
    return (
      <View style={{ alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: good ? alpha(p.green, 0.1) : alpha(p.text, 0.04), marginVertical: 6, maxWidth: "90%" }}>
        <Text style={{ fontFamily: F.mono500, fontSize: 12, color: p.textMuted }}>{when(m.at).slice(-5)}</Text>
        <Text style={{ fontFamily: F.body500, fontSize: 12, color: good ? p.green : p.text, flexShrink: 1 }}>{m.text}</Text>
      </View>
    );
  }
  const sign = m.text.match(SIGN_URL);
  if (sign && m.fromDesk) {
    const url = sign[1];
    const rest = m.text.replace(url, "").trim();
    return (
      <LinearGradient
        colors={p.scheme === "dark" ? ["#1B2A55", p.surface] : [p.surface, p.surface2]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ alignSelf: "flex-start", width: "84%", borderRadius: 20, borderBottomLeftRadius: 4, padding: 14, gap: 10, marginVertical: 5 }}
      >
        <Text style={{ fontFamily: F.body600, fontSize: 11, letterSpacing: 1.3, textTransform: "uppercase", color: p.goldText }}>Charter agreement ready</Text>
        {rest ? <Text style={{ fontFamily: F.body500, fontSize: 13, color: p.text }}>{rest}</Text> : null}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <PillButton title="Open signing page" onPress={() => WebBrowser.openBrowserAsync(url)} style={{ flex: 1 }} />
          <PillButton
            title="Copy link"
            tone="muted"
            onPress={async () => {
              await Clipboard.setStringAsync(url);
              toast("Signing link copied.");
            }}
          />
        </View>
        <Text style={{ fontFamily: F.body500, fontSize: 10, color: p.textMuted }}>Desk · {when(m.at)}</Text>
      </LinearGradient>
    );
  }
  return <Bubble mine={!m.fromDesk} who={m.from || "Desk"} at={m.at} text={m.text} />;
}
