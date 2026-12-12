import React, { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/useLoad";
import { useTheme } from "@/theme/ThemeProvider";
import { alpha } from "@/theme/tokens";
import { F } from "@/theme/typography";
import { AddClientSheet, ClientCard, type CuratorClient } from "@/components/clients";
import { Rise } from "@/components/motion";
import { EmptyState, ErrorBanner, Screen, SearchInput, Skeleton } from "@/components/ui";

/** Clients: search, open, start a request for a client, add a client (same as Profile › Clients). */
export default function Clients() {
  const { p } = useTheme();
  const { data, error, reload, refreshing, onRefresh } = useLoad<CuratorClient[]>(() => api.curator.clients(), []);
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data || []).filter((c) => !q || [c.name, c.authorisedPerson, c.assistant, c.email].some((v) => String(v || "").toLowerCase().includes(q)));
  }, [data, search]);
  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh} gap={10}>
      <SearchInput value={search} onChangeText={setSearch} placeholder="Search my clients" />
      {error && !data ? <ErrorBanner text={error} onRetry={() => reload()} /> : null}
      {!data && !error ? <Skeleton rows={3} height={150} /> : null}
      {data && rows.length === 0 ? <EmptyState text={search ? "No client matches." : "No clients yet"} action={search ? undefined : "Add client"} onAction={() => setAdding(true)} /> : null}
      {rows.map((c, i) => (
        <Rise key={c.id} index={i}>
          <ClientCard c={c} />
        </Rise>
      ))}
      <Pressable
        onPress={() => setAdding(true)}
        accessibilityRole="button"
        style={{ minHeight: 56, borderRadius: 20, borderWidth: 1.5, borderStyle: "dashed", borderColor: alpha(p.gold, 0.5), alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ fontFamily: F.body700, fontSize: 14, color: p.gold }}>+ Add client</Text>
      </Pressable>
      <View style={{ height: 8 }} />
      <AddClientSheet
        visible={adding}
        onClose={() => setAdding(false)}
        onSaved={(id) => {
          setAdding(false);
          reload("silent");
          router.push(`/clients/${encodeURIComponent(id)}`);
        }}
      />
    </Screen>
  );
}
