import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, FlatList, KeyboardAvoidingView, Platform, Text, TextInput, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { api, type ThreadMessage, type ThreadTopic } from "@/lib/api";
import { emit } from "@/lib/events";
import { dayLabel } from "@/lib/format";
import { openHref } from "@/lib/links";
import { Button, LinkText, LoadState, Mu, Select, s, toast } from "@/components/ui";
import { Bubble } from "@/components/curator";
import { C } from "@/components/theme";

type Data = { messages: ThreadMessage[]; unread: number; topics: ThreadTopic[] };

/**
 * Inbox (web: AgentMessagesView): one conversation with the desk. Each message is tagged with its request,
 * quote or trip; "General" is for anything else. Choosing what a message is about also filters the conversation.
 */
export default function Inbox() {
  const params = useLocalSearchParams<{ about?: string }>();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [about, setAbout] = useState("GEN");
  const [show, setShow] = useState("all");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList<ThreadMessage>>(null);

  const reload = useCallback(async () => {
    try {
      const res = await api.curator.threadAll();
      setData(res.data);
      setError(null);
      if (res.data && res.data.unread) emit("messages-changed");
    } catch (err: any) {
      setError(err?.message || "Messages could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
    const t = setInterval(reload, 30000);
    const sub = AppState.addEventListener("change", (st) => st === "active" && reload());
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [reload]);

  const topics = useMemo(() => data?.topics || [], [data]);
  const shown = useMemo(() => (data?.messages || []).filter((m) => show === "all" || m.key === show), [data, show]);

  // Opened from a request, quote or trip ("Message desk"): choose it and show only its messages
  const wanted = String(params.about || "");
  const resolvedFor = useRef("");
  useEffect(() => {
    if (!data || !wanted || resolvedFor.current === wanted) return;
    resolvedFor.current = wanted;
    const pick = (key: string) => {
      setAbout(key);
      setShow(key);
    };
    if (data.topics.some((t) => t.key === wanted)) return pick(wanted);
    // A quote or trip id: the server knows which conversation it belongs to
    api.curator
      .thread(wanted)
      .then((r) => {
        const key = r?.data?.key;
        if (key) {
          reload().then(() => pick(key));
        }
      })
      .catch(() => undefined);
  }, [data, wanted, reload]);

  useEffect(() => {
    if (topics.length && !topics.some((t) => t.key === about)) setAbout("GEN");
  }, [topics, about]);

  useEffect(() => {
    const t = setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 50);
    return () => clearTimeout(t);
  }, [shown.length]);

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await api.curator.sendThread(about, body);
      setText("");
      await reload();
    } catch (err: any) {
      toast(err?.message || "The message could not be sent.", "error");
    } finally {
      setSending(false);
    }
  };

  const topicLabel = (t: ThreadTopic) => (t.key === "GEN" ? "General" : [t.tag, t.label].filter(Boolean).join(" · "));
  const topicOptions = topics.map((t) => ({ label: topicLabel(t), value: t.key }));
  const shownTopic = show === "all" ? null : topics.find((t) => t.key === show);
  const pickAbout = (key: string) => {
    setAbout(key);
    setShow(key === "GEN" ? "all" : key);
  };
  const pickShow = (key: string) => {
    setShow(key);
    if (key !== "all") setAbout(key);
  };

  if (!data) {
    return (
      <View style={{ flex: 1, padding: 16, backgroundColor: C.cream }}>
        <LoadState loading={loading} error={error} onRetry={reload} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.cream }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        {topics.length > 1 ? <Select value={show} onChange={pickShow} options={[{ label: "Everything", value: "all" }, ...topicOptions]} /> : null}
        {shownTopic ? (
          <Mu style={{ marginBottom: 8 }}>
            Showing only {shownTopic.tag || topicLabel(shownTopic)}
            {shownTopic.label ? ` · ${shownTopic.label}` : ""} · <LinkText onPress={() => pickShow("all")}>Show everything</LinkText>
            {shownTopic.href ? (
              <>
                {" · "}
                <LinkText onPress={() => openHref(shownTopic.href)}>Open</LinkText>
              </>
            ) : null}
          </Mu>
        ) : (
          <Mu style={{ marginBottom: 8 }}>One conversation with the desk. Each message is tagged with its request, quote or trip. Pick one above to see only its messages.</Mu>
        )}
      </View>
      <FlatList
        ref={listRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}
        data={shown}
        keyExtractor={(m) => `${m.key}-${m.id}`}
        renderItem={({ item: m, index }) => {
          const prev = shown[index - 1];
          const newDay = !prev || dayLabel(prev.at) !== dayLabel(m.at);
          return (
            <View>
              {newDay ? <Text style={[s.mu, { textAlign: "center", marginVertical: 8 }]}>{dayLabel(m.at)}</Text> : null}
              <Bubble
                mine={!(m.system || m.fromDesk)}
                who={m.system ? "Update" : m.fromDesk ? "Desk" : "You"}
                at={m.at}
                text={m.text}
                tag={m.tag}
                onTag={m.href ? () => openHref(m.href) : undefined}
              />
            </View>
          );
        }}
        ListEmptyComponent={
          <Mu style={{ paddingVertical: 16 }}>{shownTopic ? "No messages about this yet. Write to the desk below." : "No messages yet. Write to the desk below; choose what it is about, or General."}</Mu>
        }
      />
      <View style={{ borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.white, padding: 12, gap: 8 }}>
        {topicOptions.length ? <Select value={about} onChange={pickAbout} options={topicOptions} style={{ marginBottom: 0 }} /> : null}
        <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={`Write a message${about && about !== "GEN" ? ` · tagged ${topics.find((t) => t.key === about)?.tag || ""}` : ""}`}
            placeholderTextColor={C.mute}
            multiline
            style={[s.input, { flex: 1, maxHeight: 120 }]}
          />
          <Button title={sending ? "…" : "Send"} variant="primary" onPress={send} disabled={sending || !text.trim()} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
