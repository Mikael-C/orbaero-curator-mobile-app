import React, { useMemo, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/useLoad";
import { Actions, Button, Card, Field, LinkText, LoadState, Mu, Pill, Screen, T } from "@/components/ui";
import { AddClientSheet, type CuratorClient } from "@/components/clients";
import { C } from "@/components/theme";

/** Clients (web: AgentClientsView): search, add, open, start a request for a client. */
export default function Clients() {
  const { data, error, loading, reload, refreshing, onRefresh } = useLoad<CuratorClient[]>(() => api.curator.clients(), []);
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data || []).filter((c) => !q || [c.name, c.authorisedPerson, c.assistant, c.email].some((v) => String(v || "").toLowerCase().includes(q)));
  }, [data, search]);
  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Field value={search} onChangeText={setSearch} placeholder="Search clients" autoCapitalize="none" />
      <Button title="Add client" variant="primary" onPress={() => setAdding(true)} style={{ marginBottom: 12 }} />
      {!data ? (
        <LoadState loading={loading} error={error} onRetry={() => reload()} />
      ) : rows.length === 0 ? (
        <Card>
          <Mu>{search ? "No client matches." : "No clients yet. Add your first client."}</Mu>
        </Card>
      ) : (
        rows.map((c) => (
          <Card key={c.id}>
            <T bold onPress={() => router.push(`/clients/${encodeURIComponent(c.id)}`)}>
              {c.name}
            </T>
            <Mu>{[c.type, c.lastTrip && c.lastTrip !== "—" ? `last trip ${c.lastTrip}` : ""].filter(Boolean).join(" · ")}</Mu>
            <T style={{ marginTop: 4 }}>
              {c.authorisedPerson}
              {c.people ? <Mu>{`  +${c.people} authorised`}</Mu> : null}
            </T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
              <Pill tone="gr">{`${c.trips} trip${c.trips === 1 ? "" : "s"}`}</Pill>
              {c.missingPassports ? <Pill tone="warn">{`${c.missingPassports} passports missing`}</Pill> : <Pill tone="ok">Passports complete</Pill>}
              {c.followUps ? <Pill tone="warn">{`${c.followUps} follow-up${c.followUps === 1 ? "" : "s"}`}</Pill> : null}
            </View>
            <Actions style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10, gap: 16 }}>
              <LinkText onPress={() => router.push(`/clients/${encodeURIComponent(c.id)}`)}>Open</LinkText>
              <LinkText onPress={() => router.push(`/requests/new?client=${encodeURIComponent(c.id)}`)}>New request</LinkText>
            </Actions>
          </Card>
        ))
      )}
      <Mu>
        Open a client to edit their details, add authorised persons, notes, follow-ups and preferences. Adding a client creates the account and its authorised person once. If the desk already has them, you link them instead.
      </Mu>
      <AddClientSheet
        visible={adding}
        onClose={() => setAdding(false)}
        onSaved={() => {
          setAdding(false);
          reload("silent");
        }}
      />
    </Screen>
  );
}
