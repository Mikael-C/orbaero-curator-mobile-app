/** Form fields shared by several screens: names in three parts, nationality, airport search. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Field, Label, Mu, Sheet, T, s } from "./ui";
import { C } from "./theme";
import { joinName, splitFullName, type NameParts } from "@/lib/format";
import { NATIONALITIES, searchNationalities } from "@/lib/nationalities";
import { airportByIcao, airportLabel, loadAirportDirectory, searchAirports, type Airport } from "@/lib/airports";

/** First, middle (optional) and last name, joined into one full name (the web portal's NameFields) */
export function NameFields({
  value,
  onChange,
  labels = ["First name", "Middle name (optional)", "Last name"],
  required = true
}: {
  value: string;
  onChange: (full: string) => void;
  labels?: [string, string, string];
  required?: boolean;
}) {
  const [parts, setParts] = useState<NameParts>(() => splitFullName(value));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setParts(splitFullName(value));
    }
  }, [value]);
  const set = (k: keyof NameParts, v: string) => {
    const next = { ...parts, [k]: v };
    setParts(next);
    const full = joinName(next);
    last.current = full;
    onChange(full);
  };
  return (
    <View>
      <Field label={`${labels[0]}${required ? "" : ""}`} value={parts.first} onChangeText={(v) => set("first", v)} autoCapitalize="words" />
      <Field label={labels[1]} value={parts.middle} onChangeText={(v) => set("middle", v)} autoCapitalize="words" />
      <Field label={labels[2]} value={parts.last} onChangeText={(v) => set("last", v)} autoCapitalize="words" />
    </View>
  );
}

/** Nationality as written on passports, chosen from the list (search by nationality, country or code) */
export function NationalityField({ label = "Nationality", value, onChange, error }: { label?: string; value: string; onChange: (v: string) => void; error?: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const list = useMemo(() => (q.trim() ? searchNationalities(q, 40) : NATIONALITIES), [q]);
  return (
    <View style={{ marginBottom: 12 }}>
      <Label>{label}</Label>
      <Pressable onPress={() => setOpen(true)} style={[s.input, s.selectBox, error && s.inputErr]}>
        <Text style={[s.t, !value && { color: C.mute }, { flex: 1 }]}>{value || "Choose"}</Text>
        <Text style={{ color: C.mute }}>▾</Text>
      </Pressable>
      <Sheet visible={open} title={label} onClose={() => setOpen(false)}>
        <Field value={q} onChangeText={setQ} placeholder="Nationality, country or code" autoCapitalize="none" />
        {list.map((n) => (
          <Pressable
            key={n.iso + n.n}
            onPress={() => {
              onChange(n.n);
              setOpen(false);
              setQ("");
            }}
            style={({ pressed }) => [s.option, n.n === value && { backgroundColor: C.goldTint }, pressed && { opacity: 0.6 }]}
          >
            <T>{n.n}</T>
            <Mu>
              {n.c} · {n.iso}
            </Mu>
          </Pressable>
        ))}
      </Sheet>
    </View>
  );
}

/** Airport picker: type a city, name or code; shows "Lagos (DNMM)" (the web portal's CuratorAirportInput) */
export function AirportField({
  label,
  value,
  onChange,
  placeholder = "City or ICAO",
  error
}: {
  label?: string;
  value: string;
  onChange: (icao: string, airport?: Airport) => void;
  placeholder?: string;
  error?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Airport[]>([]);
  const [busy, setBusy] = useState(false);
  const seqRef = useRef(0);
  useEffect(() => {
    loadAirportDirectory();
  }, []);
  useEffect(() => {
    if (!open) return;
    const n = ++seqRef.current;
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    setBusy(true);
    const t = setTimeout(() => {
      searchAirports(q, 12)
        .then((r) => n === seqRef.current && setResults(r))
        .finally(() => n === seqRef.current && setBusy(false));
    }, 200);
    return () => clearTimeout(t);
  }, [q, open]);
  const known = airportByIcao(value);
  const shown = known ? airportLabel(known) : value;
  const typedCode = q.trim().toUpperCase();
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <Label>{label}</Label> : null}
      <Pressable onPress={() => setOpen(true)} style={[s.input, s.selectBox, error && s.inputErr]}>
        <Text style={[s.t, !shown && { color: C.mute }, { flex: 1 }]} numberOfLines={1}>
          {shown || placeholder}
        </Text>
        <Text style={{ color: C.mute }}>✈</Text>
      </Pressable>
      <Sheet visible={open} title={label || "Airport"} onClose={() => setOpen(false)}>
        <Field value={q} onChangeText={setQ} placeholder="Type a city, airport or code" autoCapitalize="none" autoFocus />
        {busy ? <ActivityIndicator color={C.gold} style={{ marginVertical: 8 }} /> : null}
        {results.map((a) => (
          <Pressable
            key={a.icao}
            onPress={() => {
              onChange(a.icao, a);
              setOpen(false);
              setQ("");
            }}
            style={({ pressed }) => [s.option, { flexDirection: "row", justifyContent: "space-between", gap: 10 }, pressed && { opacity: 0.6 }]}
          >
            <View style={{ flex: 1 }}>
              <T numberOfLines={1}>{a.city || a.name}</T>
              <Mu numberOfLines={1}>{[a.name, a.country].filter(Boolean).join(" · ")}</Mu>
            </View>
            <Text style={[s.mono, { color: C.gold, fontWeight: "600" }]}>{a.icao}</Text>
          </Pressable>
        ))}
        {!busy && q.trim().length >= 2 && results.length === 0 ? <Mu style={{ paddingVertical: 8 }}>No airport found.</Mu> : null}
        {/^[A-Z0-9]{4}$/.test(typedCode) && !results.some((a) => a.icao === typedCode) ? (
          <Pressable
            onPress={() => {
              onChange(typedCode);
              setOpen(false);
              setQ("");
            }}
            style={s.option}
          >
            <T>Use the code {typedCode}</T>
          </Pressable>
        ) : null}
      </Sheet>
    </View>
  );
}
