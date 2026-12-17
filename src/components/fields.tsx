/** Form fields shared by several screens: names in three parts, nationality, airport search. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Field, Label, Mu, Select, Sheet, T, s } from "./ui";
import { DIAL_CODES, joinPhone, splitPhone } from "@/lib/dialCodes";
import { C } from "./theme";
import { joinName, splitFullName, type NameParts } from "@/lib/format";
import { NATIONALITIES, searchNationalities } from "@/lib/nationalities";
import { airportByIcao, airportLabel, loadAirportDirectory, type Airport } from "@/lib/airports";
import { useTheme } from "@/theme/ThemeProvider";
import { Icon } from "./icons";
import { AirportSearchSheet } from "./sheets";

/**
 * Phone number with its country calling code: the code is picked from every country (searchable, nothing chosen
 * by default) and the number typed beside it. onChange gives the stored form "+41 79 123 45 67".
 */
const DIAL_OPTIONS = DIAL_CODES.map((d) => ({ value: d.iso, label: `+${d.dial} ${d.iso}`, sub: d.country }));
export function PhoneField({ label, value, onChange }: { label: string; value: string; onChange: (full: string) => void }) {
  const [iso, setIso] = useState(() => splitPhone(value).iso);
  const [num, setNum] = useState(() => splitPhone(value).number);
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      const p = splitPhone(value);
      setIso(p.iso);
      setNum(p.number);
    }
  }, [value]);
  const push = (nextIso: string, nextNum: string) => {
    const full = joinPhone(nextIso, nextNum);
    last.current = full;
    onChange(full);
  };
  return (
    <View style={{ marginBottom: 12 }}>
      <Label>{label}</Label>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
        <Select
          value={iso}
          options={DIAL_OPTIONS}
          placeholder="Code"
          searchable
          onChange={(v) => {
            setIso(v);
            push(v, num);
          }}
          style={{ width: 118, marginBottom: 0 }}
        />
        <Field
          value={num}
          onChangeText={(v) => {
            setNum(v);
            push(iso, v);
          }}
          keyboardType="phone-pad"
          placeholder="Phone number"
          style={{ flex: 1, marginBottom: 0 }}
        />
      </View>
      {num.trim() && !iso && !num.trim().startsWith("+") ? <Mu style={{ marginTop: 6 }}>Choose the country code.</Mu> : null}
    </View>
  );
}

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

/** Airport picker: shows "Lagos (DNMM)"; tapping opens the full-screen airport search with the input at the top. */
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
  const { p } = useTheme();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    loadAirportDirectory();
  }, []);
  const known = airportByIcao(value);
  const shown = known ? airportLabel(known) : value;
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <Label>{label}</Label> : null}
      <Pressable onPress={() => setOpen(true)} style={[s.input, s.selectBox, error && s.inputErr]} accessibilityRole="button" accessibilityLabel={`${label || "Airport"}: ${shown || "not chosen"}`}>
        <Text style={[s.t, !shown && { color: p.textMuted }, { flex: 1 }]} numberOfLines={1}>
          {shown || placeholder}
        </Text>
        <Icon name="plane" size={16} color={p.gold} />
      </Pressable>
      <AirportSearchSheet visible={open} title={label ? `${label}: city or ICAO` : "City or ICAO"} onClose={() => setOpen(false)} onPick={(icao, a) => onChange(icao, a)} />
    </View>
  );
}
