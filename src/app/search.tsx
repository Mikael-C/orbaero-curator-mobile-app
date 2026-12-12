import { useTheme } from "@/theme/ThemeProvider";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { api } from "@/lib/api";
import { openHref } from "@/lib/links";
import { Card, Field, Mu, RefId, Row, Screen, T } from "@/components/ui";
import { C } from "@/components/theme";

const TYPE_LABEL: Record<string, string> = { request: "Request", quote: "Quote", agreement: "Agreement", trip: "Trip", invoice: "Invoice", credit_note: "Credit note" };
/** "QUO-FE1013-002" or "fe10" → "FE1013" / "FE10" (the part search works on) */
const coreOf = (q: string) => {
  const m = String(q || "").toUpperCase().match(/([A-Z]{2}\d{0,6})/);
  return m ? m[1] : String(q || "").trim().toUpperCase();
};
type Group = { core: string; exact: boolean; items: { type: string; ref: string; label: string; href: string }[] };

/** Search by reference (web: GlobalSearch): every record of a trip, grouped by its code. */
export default function Search() {
  useTheme();
  const [q, setQ] = useState("");
  const [groups, setGroups] = useState<Group[]>([]);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    const core = coreOf(q);
    if (core.length < 2) {
      setGroups([]);
      return;
    }
    const n = ++seq.current;
    setBusy(true);
    const t = setTimeout(() => {
      api
        .search(q)
        .then((res) => n === seq.current && setGroups(res?.data?.groups || []))
        .catch(() => n === seq.current && setGroups([]))
        .finally(() => n === seq.current && setBusy(false));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <Screen>
      <Field value={q} onChangeText={setQ} placeholder="Search IDs, e.g. FE1013 or QUO-FE1013-002" autoCapitalize="characters" autoFocus />
      {busy ? <ActivityIndicator color={C.gold} /> : null}
      {!busy && coreOf(q).length >= 2 && groups.length === 0 ? <Mu>Nothing found for {coreOf(q)}.</Mu> : null}
      {groups.map((g) => (
        <Card key={g.core}>
          <Mu>
            {g.core}
            {g.exact ? "" : ` · starts with ${coreOf(q)}`}
          </Mu>
          {g.items.map((it, i) => (
            <Row
              key={it.ref + it.href}
              first={i === 0}
              onPress={() => openHref(it.href)}
              label={
                <View>
                  <RefId value={it.ref} size={15} />
                  <Mu numberOfLines={1}>{it.label}</Mu>
                </View>
              }
              value={<T style={{ color: C.sub, fontSize: 13 }}>{TYPE_LABEL[it.type] || it.type}</T>}
            />
          ))}
        </Card>
      ))}
      {coreOf(q).length < 2 ? <Mu>Type at least two characters of a trip code, for example FE10.</Mu> : null}
    </Screen>
  );
}
