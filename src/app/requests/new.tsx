import React, { useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View, type ScrollViewInstance } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { api } from "@/lib/api";
import { emit } from "@/lib/events";
import { CURATOR_RATE_CAP, dayShort, todayIso } from "@/lib/format";
import { Button, Card, Checkbox, DateField, Field, H2, Label, LinkText, Mu, Notice, Segmented, Select, T, TimeField, toast } from "@/components/ui";
import { AirportField } from "@/components/fields";
import { AddClientSheet, type CuratorClient } from "@/components/clients";
import { C } from "@/components/theme";
import { useAuth } from "@/lib/auth";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const STEPS = ["Client", "Route, passengers and dates", "Aircraft and options", "Luggage, pets and weapons", "Services", "Mark-up and send"];
const CATEGORIES = ["Light", "Midsize", "Super midsize", "Heavy", "Ultra long range"];
const CATEGORY_FROM_KEY: Record<string, string> = { light: "Light", midsize: "Midsize", "super-midsize": "Super midsize", large: "Heavy", "ultra-long-range": "Ultra long range" };
const VEHICLES = ["Sedan", "SUV", "Van", "Luxury"];
const FLEX = ["Fixed", "± 1 hour", "± 2 hours", "± 3 hours", "Same day"];
const SPECIES = ["Dog", "Cat", "Bird", "Other"];
const TRAVELS = ["In cabin", "Carrier", "Hold"];
const HELI_TYPES = ["Twin-engine", "Single-engine", "VIP twin-engine (AW139 / EC155)"];

type TripType = "one_way" | "round_trip" | "multi_leg";
interface Leg {
  from: string;
  to: string;
  date: string;
  time: string;
  flex: string;
}
interface LegAircraft {
  category: string;
  model: string;
  why: string;
}
interface Weapon {
  type: string;
  count: string;
  permit: string;
}
interface Pet {
  name: string;
  species: string;
  breed: string;
  weightKg: string;
  travels: string;
}
interface GroundLeg {
  selected: boolean;
  arrival: { enabled: boolean; location: string; vehicle: string };
  departure: { enabled: boolean; location: string; vehicle: string };
  passengers: string;
  special: string;
}
interface HeliLeg {
  selected: boolean;
  passengers: string;
  type: string;
  from: string;
  to: string;
  luggage: string;
}
interface ExtraTransfer {
  pickup: string;
  dropoff: string;
  when: string;
  vehicle: string;
}

const emptyLeg = (): Leg => ({ from: "", to: "", date: "", time: "", flex: "Fixed" });
const BAG_SIZES = [
  { key: "large", label: "Large suitcases", hint: "Checked size, about 75–80 cm · up to 32 kg", short: "large" },
  { key: "medium", label: "Medium suitcases", hint: "About 65–70 cm · up to 23 kg", short: "medium" },
  { key: "cabin", label: "Cabin bags", hint: "Up to 55 × 40 × 20 cm · carry-on", short: "cabin" },
  { key: "soft", label: "Soft bags / duffels", hint: "Fit small jets best", short: "soft" }
] as const;
type BagKey = (typeof BAG_SIZES)[number]["key"];
type Bags = Record<BagKey, string>;
const bagNum = (v: string) => Math.max(0, Math.floor(Number(v) || 0));
const bagsText = (b: Bags) =>
  BAG_SIZES.filter((x) => bagNum(b[x.key]) > 0)
    .map((x) => {
      const n = bagNum(b[x.key]);
      const noun = x.key === "large" || x.key === "medium" ? "suitcase" : "bag";
      return `${n} ${x.short} ${noun}${n === 1 ? "" : "s"}`;
    })
    .join(" · ");
const emptyGround = (): GroundLeg => ({ selected: false, arrival: { enabled: true, location: "", vehicle: "Sedan" }, departure: { enabled: false, location: "", vehicle: "SUV" }, passengers: "", special: "" });
const emptyHeli = (): HeliLeg => ({ selected: false, passengers: "", type: "Twin-engine", from: "", to: "", luggage: "" });
const opts = (list: readonly string[]) => list.map((x) => ({ label: x, value: x }));

function Box({ title, right, children }: { title?: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View style={{ borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 12, marginBottom: 12, backgroundColor: C.white }}>
      {title || right ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          {title ? <T bold>{title}</T> : <View />}
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

function Chips({ options, value, onChange }: { options: readonly string[]; value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
      {options.map((o) => (
        <Pressable key={o} onPress={() => onChange(o)} style={{ borderWidth: 1, borderColor: value === o ? C.nav : C.line, backgroundColor: value === o ? C.nav : C.white, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 }}>
          <Text style={{ color: value === o ? C.white : C.ink, fontSize: 14 }}>{o}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** New request, six steps (web: AgentNewRequestWizard): client, route, aircraft, luggage, services, mark-up and send. */
export default function NewRequest() {
  const params = useLocalSearchParams<Record<string, string>>();
  const insets = useSafeAreaInsets();
  const { refreshMe } = useAuth();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);

  // 1 · Client
  const [clients, setClients] = useState<CuratorClient[] | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [client, setClient] = useState<CuratorClient | null>(null);
  const [adding, setAdding] = useState(false);

  // 2 · Route & dates
  const today = todayIso();
  const initialTrip: TripType = params.trip === "one_way" ? "one_way" : params.trip === "multi_leg" ? "multi_leg" : params.from ? "round_trip" : "one_way";
  const [tripType, setTripType] = useState<TripType>(initialTrip);
  const [legs, setLegs] = useState<Leg[]>(() => {
    if (params.legs) {
      try {
        const parsed = JSON.parse(String(params.legs));
        if (Array.isArray(parsed) && parsed.length >= 1) {
          return parsed.map((l: any) => ({ ...emptyLeg(), from: String(l?.from || "").toUpperCase(), to: String(l?.to || "").toUpperCase(), date: String(l?.date || ""), time: String(l?.time || "") }));
        }
      } catch {
        // fall through
      }
    }
    const route = String(params.route || "")
      .split(",")
      .map((x) => x.trim().toUpperCase())
      .filter(Boolean);
    if (initialTrip === "multi_leg" && route.length >= 3) return route.slice(1).map((code, i) => ({ ...emptyLeg(), from: route[i], to: code, date: i === 0 ? String(params.date || "") : "" }));
    return [{ ...emptyLeg(), from: String(params.from || "").toUpperCase(), to: String(params.to || "").toUpperCase(), date: String(params.date || ""), time: String(params.time || "") }];
  });
  const [ret, setRet] = useState<Leg>({ ...emptyLeg(), date: String(params.date || "") });

  // 3 · Aircraft
  const prefCategory = CATEGORY_FROM_KEY[String(params.category || "")] || "";
  const [aircraftMode, setAircraftMode] = useState<"same" | "per_leg">("same");
  const [optionsWanted, setOptionsWanted] = useState(1);
  const [optionCats, setOptionCats] = useState<string[]>([]);
  const [practice, setPractice] = useState(false);
  const [aircraft, setAircraft] = useState<LegAircraft[]>([{ category: prefCategory, model: "", why: "" }]);

  // 4 · Passengers, luggage, pets
  const [passengers, setPassengers] = useState(String(params.pax || ""));
  const [legPax, setLegPax] = useState<string[]>([]);
  const paxOfLeg = (i: number) => (i > 0 && legPax[i] !== undefined && legPax[i] !== "" ? legPax[i] : passengers);
  const [petLegs, setPetLegs] = useState<(boolean | undefined)[]>([false]);
  const [weaponLegs, setWeaponLegs] = useState<(boolean | undefined)[]>([false]);
  const onLeg = (list: (boolean | undefined)[], i: number) => (i > 0 && list[i] !== undefined ? Boolean(list[i]) : Boolean(list[0]));
  const [weapons, setWeapons] = useState<Weapon[]>([{ type: "", count: "1", permit: "" }]);
  const [bags, setBags] = useState<Bags>({ large: "", medium: "", cabin: "", soft: "" });
  const [luggageWeight, setLuggageWeight] = useState("");
  const holdBags = bagNum(bags.large) + bagNum(bags.medium) + bagNum(bags.soft);
  const allBags = holdBags + bagNum(bags.cabin);
  const [oversize, setOversize] = useState("");
  const [pets, setPets] = useState<Pet[]>([{ name: "", species: "Dog", breed: "", weightKg: "", travels: "In cabin" }]);

  // 5 · Services
  const [ground, setGround] = useState<GroundLeg[]>([]);
  const [groundExtra, setGroundExtra] = useState<ExtraTransfer[]>([]);
  const [heli, setHeli] = useState<HeliLeg[]>([]);
  const [heliExtra, setHeliExtra] = useState<(HeliLeg & { when: string })[]>([]);
  const [catering, setCatering] = useState(false);
  const [deicing, setDeicing] = useState(false);
  const [meetAssist, setMeetAssist] = useState(false);
  const [notes, setNotes] = useState("");

  // 6 · Margin & send
  const [marginPct, setMarginPct] = useState("8");
  const [balance, setBalance] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [needTokens, setNeedTokens] = useState(false);

  const loadClients = async (selectId?: string) => {
    try {
      const res = await api.curator.clients();
      const list: CuratorClient[] = res.data || [];
      setClients(list);
      setClientError(null);
      const want = selectId || params.client;
      if (want) {
        const found = list.find((c) => c.id === want);
        if (found) setClient(found);
      }
    } catch (err: any) {
      setClientError(err?.message || "Your clients could not be loaded.");
    }
  };
  useEffect(() => {
    loadClients();
    api.curator
      .me()
      .then((r) => {
        setBalance(Number(r?.data?.tokens) || 0);
        setPractice(r?.data ? r.data.agreementSigned === false : false);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Legs as flown: a round trip adds the return leg. */
  const flightLegs: Leg[] = useMemo(() => {
    if (tripType === "round_trip") return [legs[0], { ...ret, from: legs[0].to, to: legs[0].from }];
    if (tripType === "one_way") return [legs[0]];
    return legs;
  }, [tripType, legs, ret]);
  const petLegIdx = flightLegs.map((_, i) => i).filter((i) => onLeg(petLegs, i));
  const weaponLegIdx = flightLegs.map((_, i) => i).filter((i) => onLeg(weaponLegs, i));
  const hasPets = petLegIdx.length > 0;
  const hasWeapons = weaponLegIdx.length > 0;
  const setLegFlag = (which: "pets" | "weapons", i: number, v: boolean) =>
    (which === "pets" ? setPetLegs : setWeaponLegs)((prev) => {
      const next = [...prev];
      next[i] = i === 0 ? v : v === Boolean(prev[0]) ? undefined : v;
      return next;
    });

  useEffect(() => {
    const n = flightLegs.length;
    setAircraft((prev) => (prev.length === n ? prev : Array.from({ length: n }, (_, i) => prev[i] || { ...prev[0], model: "", why: "" })));
    setGround((prev) => (prev.length === n ? prev : Array.from({ length: n }, (_, i) => prev[i] || emptyGround())));
    setHeli((prev) => (prev.length === n ? prev : Array.from({ length: n }, (_, i) => prev[i] || emptyHeli())));
  }, [flightLegs.length]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = clients || [];
    if (!q) return list.slice(0, 8);
    return list.filter((c) => [c.name, c.authorisedPerson, c.assistant, c.email].some((v) => String(v || "").toLowerCase().includes(q)));
  }, [clients, search]);

  const tokenCost = flightLegs.length;
  const legDateFlag = (i: number): string | null => {
    const l = flightLegs[i];
    if (!l || !l.date) return null;
    if (l.date < today) return `Leg ${i + 1}: dates in the past cannot be requested.`;
    if (i > 0) {
      const prev = flightLegs[i - 1];
      if (prev?.date && l.date < prev.date)
        return tripType === "round_trip" ? `Return leg cannot be dated before Leg 1 (${dayShort(prev.date)}).` : `Leg ${i + 1} cannot be dated before Leg ${i} (${dayShort(prev.date)}).`;
      if (prev?.date && l.date === prev.date && l.time && prev.time && l.time < prev.time)
        return tripType === "round_trip" ? `Return departure (${l.time}) cannot be before Leg 1 (${prev.time}).` : `Leg ${i + 1} departure (${l.time}) cannot be before Leg ${i} (${prev.time}).`;
    }
    return null;
  };

  const validate = (s: number): string | null => {
    if (s === 1 && !client) return "Pick the client first.";
    if (s === 2) {
      for (let i = 0; i < flightLegs.length; i++) {
        const l = flightLegs[i];
        if (!l.from || !l.to) return `Leg ${i + 1}: pick both airports.`;
        if (l.from === l.to) return `Leg ${i + 1}: departure and destination are the same.`;
        if (!l.date) return `Leg ${i + 1}: add the date.`;
        const dateFlag = legDateFlag(i);
        if (dateFlag) return dateFlag;
      }
      if (!(Number(passengers) >= 1)) return "Leg 1: add the number of passengers.";
      for (let i = 1; i < flightLegs.length; i++) if (!(Number(paxOfLeg(i)) >= 1)) return `Leg ${i + 1}: add the number of passengers.`;
    }
    if (s === 3) {
      const list = aircraftMode === "same" ? [aircraft[0]] : aircraft;
      if (list.some((a) => !a || !a.category)) return aircraftMode === "same" ? "Pick a category." : "Pick a category for every leg.";
      for (let k = 1; k < optionsWanted; k++) if (!optionCats[k]) return `Pick a category for option ${"ABCD"[k]}.`;
    }
    if (s === 4) {
      if (hasPets && !pets.some((p) => p.species || p.breed)) return "Add the pet details, or untick Pets on the legs (step 2).";
      if (hasWeapons && !weapons.some((w) => w.type.trim())) return "Add the weapon type, or untick Weapons on the legs (step 2).";
    }
    return null;
  };

  const go = (target: number) => {
    if (target > step) {
      for (let s = step; s < target; s++) {
        const msg = validate(s);
        if (msg) {
          setStep(s);
          setError(msg);
          return;
        }
      }
    }
    setError(null);
    setStep(target);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const submit = async () => {
    for (let s = 1; s <= 5; s++) {
      const msg = validate(s);
      if (msg) {
        setStep(s);
        setError(msg);
        return;
      }
    }
    const rate = Number(marginPct);
    if (!(rate >= 0) || rate > CURATOR_RATE_CAP) {
      setStep(6);
      setError(`Your margin can be at most ${CURATOR_RATE_CAP} %.`);
      return;
    }
    setSending(true);
    setError(null);
    setNeedTokens(false);
    const aircraftList = aircraftMode === "same" ? flightLegs.map(() => aircraft[0]) : aircraft;
    try {
      const created = await api.curator.createRequest({
        clientId: client!.id,
        tripType,
        legs: flightLegs.map((l, i) => ({ ...l, pax: Number(paxOfLeg(i)) || Number(passengers), pets: onLeg(petLegs, i), weapons: onLeg(weaponLegs, i) })),
        passengers: Number(passengers),
        aircraftMode,
        legAircraft: aircraftList,
        suitcases: holdBags,
        luggageSizes: { large: bagNum(bags.large), medium: bagNum(bags.medium), cabin: bagNum(bags.cabin), soft: bagNum(bags.soft) },
        luggageWeightKg: Number(luggageWeight) > 0 ? Math.round(Number(luggageWeight)) : undefined,
        oversizeItems: oversize,
        hasPets,
        pets: hasPets ? pets.map((p) => ({ ...p, weightKg: Number(p.weightKg) || 0, legs: petLegIdx })) : [],
        hasWeapons,
        weapons: hasWeapons
          ? weapons.filter((w) => w.type.trim()).map((w) => ({ type: w.type.trim(), count: Math.max(1, Number(w.count) || 1), permit: w.permit.trim(), legs: weaponLegIdx }))
          : [],
        ground: {
          enabled: ground.some((g) => g.selected) || groundExtra.length > 0,
          legs: ground.map((g, i) => ({ ...g, leg: i + 1, passengers: Number(g.passengers) || Number(passengers) })),
          extra: groundExtra
        },
        helicopter: {
          enabled: heli.some((h) => h.selected) || heliExtra.length > 0,
          legs: heli.map((h, i) => ({ ...h, leg: i + 1, when: "on arrival", passengers: Number(h.passengers) || Number(passengers) })),
          extra: heliExtra
        },
        catering,
        deicing,
        meetAssist,
        notes,
        marginPct: Number(marginPct) || 0,
        optionsWanted,
        optionCategories: optionsWanted > 1 ? Array.from({ length: optionsWanted }, (_, k) => (k === 0 ? aircraft[0]?.category || "" : optionCats[k] || "")) : []
      });
      emit("tokens-changed");
      refreshMe();
      toast(`Request ${created?.data?.requestNumber || ""} has been sent to the desk. ${tokenCost} token${tokenCost === 1 ? "" : "s"} used.`.replace("  ", " "));
      router.replace("/requests");
    } catch (err: any) {
      if (err?.code === "INSUFFICIENT_TOKENS") setNeedTokens(true);
      setError(err?.message || "The request could not be sent.");
      toast(err?.message || "The request could not be sent.", "error");
    } finally {
      setSending(false);
    }
  };

  // A leg's arrival becomes the next leg's departure while that one is empty or still followed it
  const updateLeg = (i: number, patch: Partial<Leg>) =>
    setLegs((prev) =>
      prev.map((l, j) => {
        if (j === i) return { ...l, ...patch };
        if (j === i + 1 && patch.to !== undefined && (!l.from || l.from === prev[i].to)) return { ...l, from: patch.to };
        return l;
      })
    );
  const updateAircraft = (i: number, patch: Partial<LegAircraft>) => setAircraft((prev) => prev.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  const updateGround = (i: number, patch: Partial<GroundLeg>) => setGround((prev) => prev.map((g, j) => (j === i ? { ...g, ...patch } : g)));
  const updateHeli = (i: number, patch: Partial<HeliLeg>) => setHeli((prev) => prev.map((h, j) => (j === i ? { ...h, ...patch } : h)));
  const legHead = (i: number) => `Leg ${i + 1} · ${flightLegs[i]?.from || "—"} → ${flightLegs[i]?.to || "—"}`;

  /* ───────────── steps ───────────── */

  const step1 = (
    <View>
      <H2>Who is the client?</H2>
      <Field label="Search my clients" value={search} onChangeText={setSearch} placeholder="Name, owner or email" autoCapitalize="none" />
      {clientError ? <Notice tone="bad">{clientError}</Notice> : null}
      {clients && filteredClients.length > 0 ? (
        <View style={{ borderWidth: 1, borderColor: C.line, borderRadius: 10, overflow: "hidden", marginBottom: 12 }}>
          {filteredClients.map((c, i) => (
            <Pressable key={c.id} onPress={() => setClient(c)} style={{ padding: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: C.line, backgroundColor: client?.id === c.id ? C.goldTint : C.white }}>
              <T bold>{c.name}</T>
              <Mu>
                {c.authorisedPerson} ({c.type === "Person" ? "client" : "owner"}){c.assistant ? ` · ${c.assistant} (assistant)` : ""} · {c.trips} trip{c.trips === 1 ? "" : "s"}
              </Mu>
            </Pressable>
          ))}
        </View>
      ) : null}
      {clients && filteredClients.length === 0 ? <Mu style={{ marginBottom: 12 }}>{search ? "No client matches." : "You have no clients yet."}</Mu> : null}
      {!clients && !clientError ? <Mu>Loading your clients…</Mu> : null}
      <T>
        Not in your list? <LinkText onPress={() => setAdding(true)}>Add a new client</LinkText>: company, authorised owner, assistant (optional), email, WhatsApp.
      </T>
      {client ? (
        <Box>
          <Mu>Selected</Mu>
          <T bold style={{ fontSize: 18 }}>
            {client.name}
          </T>
          <Mu>
            Authorised owner: {client.authorisedPerson} · Documents to: {client.documentsTo}
          </Mu>
        </Box>
      ) : null}
    </View>
  );

  const legDateBox = (i: number, value: string, onChange: (v: string) => void, min: string) => (
    <DateField label="Date" value={value} onChange={onChange} min={min} error={Boolean(legDateFlag(i))} />
  );

  const step2 = (
    <View>
      <H2>Route &amp; dates</H2>
      <Segmented
        value={tripType}
        onChange={(k) => {
          setTripType(k);
          if (k === "multi_leg" && legs.length < 2) setLegs((prev) => [...prev, { ...emptyLeg(), from: prev[0].to }]);
          if (k !== "multi_leg") setLegs((prev) => [prev[0]]);
        }}
        options={[
          ["one_way", "One way"],
          ["round_trip", "Round trip"],
          ["multi_leg", "Multi-leg"]
        ]}
      />
      {legs.map((l, i) => (
        <Box key={i} title={`Leg ${i + 1}`} right={tripType === "multi_leg" && legs.length > 2 ? <LinkText onPress={() => setLegs((prev) => prev.filter((_, j) => j !== i))}>Remove</LinkText> : undefined}>
          <AirportField label="From" value={l.from} onChange={(code) => updateLeg(i, { from: code })} />
          <AirportField label="To" value={l.to} onChange={(code) => updateLeg(i, { to: code })} />
          {legDateBox(i, l.date, (v) => updateLeg(i, { date: v }), i > 0 && legs[i - 1]?.date && legs[i - 1].date > today ? legs[i - 1].date : today)}
          <TimeField label="Departure (local)" value={l.time} onChange={(v) => updateLeg(i, { time: v })} />
          <Select label="Flexibility" value={l.flex} onChange={(v) => updateLeg(i, { flex: v })} options={opts(FLEX)} />
          {legDateFlag(i) ? <Notice tone="bad">{legDateFlag(i) || ""}</Notice> : null}
        </Box>
      ))}
      {tripType === "round_trip" ? (
        <Box title={`Leg 2 · return · ${legs[0].to || "—"} → ${legs[0].from || "—"}`}>
          {legDateBox(1, ret.date, (v) => setRet({ ...ret, date: v }), legs[0]?.date && legs[0].date > today ? legs[0].date : today)}
          <TimeField label="Departure (local)" value={ret.time} onChange={(v) => setRet({ ...ret, time: v })} />
          <Select label="Flexibility" value={ret.flex} onChange={(v) => setRet({ ...ret, flex: v })} options={opts(FLEX)} />
          {legDateFlag(1) ? <Notice tone="bad">{legDateFlag(1) || ""}</Notice> : null}
        </Box>
      ) : null}
      {tripType === "multi_leg" ? <Button title="+ Add leg" onPress={() => setLegs((prev) => [...prev, { ...emptyLeg(), from: prev[prev.length - 1].to }])} style={{ marginBottom: 12, alignSelf: "flex-start" }} /> : null}
      <Box title="On board, per leg">
        {flightLegs.map((l, i) => (
          <View key={i} style={{ borderTopWidth: i === 0 ? 0 : 1, borderTopColor: C.line, paddingTop: i === 0 ? 0 : 10 }}>
            <T bold>
              Leg {i + 1} <Text style={{ color: C.mute, fontWeight: "400" }}>{`${l.from || "—"} → ${l.to || "—"}`}</Text>
            </T>
            {i === 0 ? (
              <Field label="Passengers" value={passengers} onChangeText={(v) => setPassengers(v.replace(/[^0-9]/g, "").slice(0, 3))} keyboardType="number-pad" />
            ) : (
              <Field
                label="Passengers"
                value={legPax[i] ?? ""}
                placeholder={`${passengers || "—"} · same as leg 1`}
                onChangeText={(v) =>
                  setLegPax((list) => {
                    const next = [...list];
                    next[i] = v.replace(/[^0-9]/g, "").slice(0, 3);
                    return next;
                  })
                }
                keyboardType="number-pad"
              />
            )}
            <View style={{ flexDirection: "row", gap: 20, marginBottom: 8 }}>
              <Checkbox checked={onLeg(petLegs, i)} onChange={(v) => setLegFlag("pets", i, v)} label="Pets" />
              <Checkbox checked={onLeg(weaponLegs, i)} onChange={(v) => setLegFlag("weapons", i, v)} label="Weapons" />
            </View>
          </View>
        ))}
        {flightLegs.length > 1 ? <Mu>Legs 2 and on follow leg 1 until you change them.</Mu> : null}
        {hasPets || hasWeapons ? <Mu>Add the {[hasPets ? "pet" : "", hasWeapons ? "weapon" : ""].filter(Boolean).join(" and ")} details in step 4.</Mu> : null}
      </Box>
      <Mu>Each leg uses 1 token when the request is sent.</Mu>
    </View>
  );

  const step3 = (
    <View>
      <H2>Aircraft and options</H2>
      <Label>How many options should the desk offer?</Label>
      <Segmented
        value={optionsWanted}
        onChange={setOptionsWanted}
        options={[
          [1, "1 · one aircraft"],
          [2, "2 options"],
          [3, "3 options"],
          [4, "4 options"]
        ]}
      />
      {optionsWanted > 1 ? <Mu style={{ marginBottom: 8 }}>The desk compares {optionsWanted} aircraft. Option A uses the category below; pick a category for each other option.</Mu> : null}
      {optionsWanted > 1
        ? Array.from({ length: optionsWanted - 1 }, (_, k) => k + 1).map((k) => (
            <View key={k}>
              <Label>{`Option ${"ABCD"[k]} · category`}</Label>
              <Chips
                options={CATEGORIES}
                value={optionCats[k] || ""}
                onChange={(c) =>
                  setOptionCats((prev) => {
                    const next = [...prev];
                    next[k] = c;
                    return next;
                  })
                }
              />
            </View>
          ))
        : null}
      {flightLegs.length > 1 ? (
        <Segmented
          value={aircraftMode}
          onChange={setAircraftMode}
          options={[
            ["same", "Same aircraft on all legs"],
            ["per_leg", "Different aircraft per leg"]
          ]}
        />
      ) : null}
      {(aircraftMode === "same" ? [0] : flightLegs.map((_, i) => i)).map((i) => {
        const a = aircraft[i] || { category: "", model: "", why: "" };
        const l = flightLegs[i];
        const title =
          aircraftMode === "same"
            ? flightLegs.length > 1
              ? `All ${flightLegs.length} legs`
              : `Leg 1 · ${l.from || "—"} → ${l.to || "—"}${l.date ? ` · ${dayShort(l.date)}` : ""}`
            : `Leg ${i + 1} · ${l.from || "—"} → ${l.to || "—"}${l.date ? ` · ${dayShort(l.date)}` : ""}`;
        return (
          <Box key={i} title={title}>
            <Chips options={CATEGORIES} value={a.category} onChange={(c) => updateAircraft(i, { category: c })} />
            <Field label="Preferred model (optional)" value={a.model} onChangeText={(v) => updateAircraft(i, { model: v })} />
            <Field label="Why (optional)" value={a.why} onChangeText={(v) => updateAircraft(i, { why: v })} />
          </Box>
        );
      })}
    </View>
  );

  const step4 = (
    <View>
      <H2>Luggage, pets and weapons</H2>
      <Mu style={{ marginBottom: 10 }}>
        Passengers: {flightLegs.map((_, i) => paxOfLeg(i) || "—").join(" / ")} {flightLegs.length > 1 ? "(per leg)" : ""} · set in step 2.
      </Mu>
      <Box title="Luggage by size">
        <Mu style={{ marginBottom: 8 }}>{allBags > 0 ? `${allBags} piece${allBags === 1 ? "" : "s"} in all · ${holdBags} in the hold` : "Leave at 0 if there is no luggage"}</Mu>
        {BAG_SIZES.map((b) => (
          <Field
            key={b.key}
            label={b.label}
            value={bags[b.key]}
            placeholder="0"
            keyboardType="number-pad"
            hint={b.hint}
            onChangeText={(v) => setBags((prev) => ({ ...prev, [b.key]: v.replace(/[^0-9]/g, "").slice(0, 2) }))}
          />
        ))}
        <Field label="Oversize items" value={oversize} onChangeText={setOversize} placeholder="e.g. Golf bag ×1, skis ×2, pram" />
        <Field label="Total weight, approx. (kg, optional)" value={luggageWeight} onChangeText={(v) => setLuggageWeight(v.replace(/[^0-9]/g, "").slice(0, 4))} keyboardType="number-pad" />
      </Box>
      {hasPets ? (
        <Box title={`Pets · ${petLegIdx.map((i) => `leg ${i + 1}`).join(", ")}`}>
          {pets.map((p, i) => {
            const set = (patch: Partial<Pet>) => setPets((prev) => prev.map((x, j) => (j === i ? { ...x, ...patch } : x)));
            return (
              <View key={i} style={{ borderTopWidth: i === 0 ? 0 : 1, borderTopColor: C.line, paddingTop: i === 0 ? 0 : 10 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <T bold>Pet {i + 1}</T>
                  {pets.length > 1 ? <LinkText onPress={() => setPets((prev) => prev.filter((_, j) => j !== i))}>Remove</LinkText> : null}
                </View>
                <Field label="Name (optional)" value={p.name} onChangeText={(v) => set({ name: v })} />
                <Select label="Species" value={p.species} onChange={(v) => set({ species: v })} options={opts(SPECIES)} />
                <Field label="Breed" value={p.breed} onChangeText={(v) => set({ breed: v })} />
                <Field label="Weight kg" value={p.weightKg} onChangeText={(v) => set({ weightKg: v.replace(/[^0-9.]/g, "") })} keyboardType="decimal-pad" />
                <Select label="Travels" value={p.travels} onChange={(v) => set({ travels: v })} options={opts(TRAVELS)} />
              </View>
            );
          })}
          <Button title="+ Add pet" small onPress={() => setPets((prev) => [...prev, { name: "", species: "Dog", breed: "", weightKg: "", travels: "In cabin" }])} style={{ alignSelf: "flex-start" }} />
        </Box>
      ) : null}
      {hasWeapons ? (
        <Box title={`Weapons · ${weaponLegIdx.map((i) => `leg ${i + 1}`).join(", ")}`}>
          {weapons.map((w, i) => {
            const set = (patch: Partial<Weapon>) => setWeapons((prev) => prev.map((x, j) => (j === i ? { ...x, ...patch } : x)));
            return (
              <View key={i} style={{ borderTopWidth: i === 0 ? 0 : 1, borderTopColor: C.line, paddingTop: i === 0 ? 0 : 10 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <T bold>Weapon {i + 1}</T>
                  {weapons.length > 1 ? <LinkText onPress={() => setWeapons((prev) => prev.filter((_, j) => j !== i))}>Remove</LinkText> : null}
                </View>
                <Field label="Type" value={w.type} placeholder="e.g. Hunting rifle" onChangeText={(v) => set({ type: v })} />
                <Field label="Count" value={w.count} onChangeText={(v) => set({ count: v.replace(/[^0-9]/g, "") })} keyboardType="number-pad" />
                <Field label="Permit number (optional)" value={w.permit} onChangeText={(v) => set({ permit: v })} />
              </View>
            );
          })}
          <Button title="+ Add weapon" small onPress={() => setWeapons((prev) => [...prev, { type: "", count: "1", permit: "" }])} style={{ alignSelf: "flex-start" }} />
          <Mu style={{ marginTop: 8 }}>The desk arranges the declarations with the operator and the airports.</Mu>
        </Box>
      ) : null}
    </View>
  );

  const step5 = (
    <View>
      <H2>Services</H2>
      <Box title="Ground transportation">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, marginBottom: 8 }}>
          {flightLegs.map((_, i) => (
            <Checkbox key={i} checked={Boolean(ground[i]?.selected)} onChange={(v) => updateGround(i, { selected: v })} label={`Leg ${i + 1}`} />
          ))}
        </View>
        {ground.map((g, i) =>
          !g.selected ? null : (
            <View key={i} style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10, marginBottom: 6 }}>
              <T bold>{legHead(i)}</T>
              {(["arrival", "departure"] as const).map((k, n) => (
                <View key={k} style={{ marginTop: 6 }}>
                  <Checkbox
                    checked={g[k].enabled}
                    onChange={(v) => updateGround(i, { [k]: { ...g[k], enabled: v } } as Partial<GroundLeg>)}
                    label={`${n + 1} · ${k === "arrival" ? "On arrival · drop-off" : "On departure · pick-up"}`}
                  />
                  {g[k].enabled ? (
                    <View>
                      <Field
                        label={k === "arrival" ? "Drop-off location" : "Pick-up location"}
                        value={g[k].location}
                        onChangeText={(v) => updateGround(i, { [k]: { ...g[k], location: v } } as Partial<GroundLeg>)}
                      />
                      <Chips options={VEHICLES} value={g[k].vehicle} onChange={(v) => updateGround(i, { [k]: { ...g[k], vehicle: v } } as Partial<GroundLeg>)} />
                    </View>
                  ) : null}
                </View>
              ))}
              <Field label="Passengers" value={g.passengers} placeholder={passengers} onChangeText={(v) => updateGround(i, { passengers: v.replace(/[^0-9]/g, "") })} keyboardType="number-pad" />
              <Field label="Special requests" value={g.special} onChangeText={(v) => updateGround(i, { special: v })} />
            </View>
          )
        )}
        {groundExtra.map((x, i) => {
          const set = (patch: Partial<ExtraTransfer>) => setGroundExtra((prev) => prev.map((y, j) => (j === i ? { ...y, ...patch } : y)));
          return (
            <View key={`gx-${i}`} style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <T bold>Extra transfer {i + 1}</T>
                <LinkText onPress={() => setGroundExtra((prev) => prev.filter((_, j) => j !== i))}>Remove</LinkText>
              </View>
              <Field label="Pick-up" value={x.pickup} onChangeText={(v) => set({ pickup: v })} />
              <Field label="Drop-off" value={x.dropoff} onChangeText={(v) => set({ dropoff: v })} />
              <Field label="When" value={x.when} onChangeText={(v) => set({ when: v })} placeholder="e.g. 6 Dec 19:00" />
              <Chips options={VEHICLES} value={x.vehicle} onChange={(v) => set({ vehicle: v })} />
            </View>
          );
        })}
        <Button title="+ Add another transfer" small onPress={() => setGroundExtra((prev) => [...prev, { pickup: "", dropoff: "", when: "", vehicle: "Sedan" }])} style={{ alignSelf: "flex-start" }} />
      </Box>
      <Box title="Helicopter transfer">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, marginBottom: 8 }}>
          {flightLegs.map((_, i) => (
            <Checkbox key={i} checked={Boolean(heli[i]?.selected)} onChange={(v) => updateHeli(i, { selected: v, from: heli[i]?.from || flightLegs[i]?.to || "" })} label={`Leg ${i + 1}`} />
          ))}
        </View>
        {[...heli.map((h, i) => ({ h, i, extra: false as const })), ...heliExtra.map((h, i) => ({ h, i, extra: true as const }))].map(({ h, i, extra }) => {
          if (!extra && !h.selected) return null;
          const set = (patch: Partial<HeliLeg & { when: string }>) => (extra ? setHeliExtra((prev) => prev.map((y, j) => (j === i ? { ...y, ...patch } : y))) : updateHeli(i, patch));
          return (
            <View key={`${extra ? "hx" : "h"}-${i}`} style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <T bold>{extra ? `Extra helicopter transfer ${i + 1}` : `Leg ${i + 1} · on arrival`}</T>
                {extra ? <LinkText onPress={() => setHeliExtra((prev) => prev.filter((_, j) => j !== i))}>Remove</LinkText> : null}
              </View>
              <Field label="Passengers" value={h.passengers} placeholder={passengers} onChangeText={(v) => set({ passengers: v.replace(/[^0-9]/g, "") })} keyboardType="number-pad" />
              <Select label="Helicopter type" value={h.type} onChange={(v) => set({ type: v })} options={opts(HELI_TYPES)} />
              <Field label="From" value={h.from} onChangeText={(v) => set({ from: v })} />
              <Field label="To" value={h.to} onChangeText={(v) => set({ to: v })} />
              <Field label="Luggage" value={h.luggage} onChangeText={(v) => set({ luggage: v })} />
              {extra ? <Field label="When" value={(h as any).when || ""} onChangeText={(v) => set({ when: v })} placeholder="e.g. 6 Dec 19:00" /> : null}
            </View>
          );
        })}
        <Button title="+ Add another helicopter transfer" small onPress={() => setHeliExtra((prev) => [...prev, { ...emptyHeli(), selected: true, when: "" }])} style={{ alignSelf: "flex-start" }} />
      </Box>
      <Checkbox checked={catering} onChange={setCatering} label="Catering" />
      <Checkbox checked={deicing} onChange={setDeicing} label="De-icing protection" />
      <Checkbox checked={meetAssist} onChange={setMeetAssist} label="Meet & assist at terminal" />
      <Mu style={{ marginTop: 8 }}>No prices here: the desk prices each service in the quote.</Mu>
    </View>
  );

  const ac = (i: number) => (aircraftMode === "same" ? aircraft[0] : aircraft[i]);
  const step6 = (
    <View>
      <H2>Margin &amp; send</H2>
      <Field label="Your margin %" value={marginPct} onChangeText={(v) => setMarginPct(v.replace(/[^0-9.]/g, "").slice(0, 5))} keyboardType="decimal-pad" />
      <Mu style={{ marginBottom: 12 }}>
        Up to {CURATOR_RATE_CAP} %, added on top of the net price. The client sees only the final price.
        {Number(marginPct) > CURATOR_RATE_CAP ? `\nThe most you can set is ${CURATOR_RATE_CAP} %. Talk to the desk if this trip needs more.` : ""}
      </Mu>
      <Box>
        <T>
          <Text style={{ color: C.mute }}>Client: </Text>
          {client?.name || "—"}
        </T>
        {flightLegs.map((l, i) => (
          <T key={i}>
            <Text style={{ color: C.mute }}>{`Leg ${i + 1}: `}</Text>
            {`${l.from} → ${l.to} · ${dayShort(l.date)}${l.time ? ` ${l.time} LT` : ""} · ${ac(i)?.category || "any category"}${ac(i)?.model ? ` (${ac(i)?.model})` : ""}`}
          </T>
        ))}
        {optionsWanted > 1 ? (
          <T>
            <Text style={{ color: C.mute }}>Options: </Text>
            {Array.from({ length: optionsWanted }, (_, k) => `${"ABCD"[k]} ${k === 0 ? aircraft[0]?.category || "any" : optionCats[k] || "any"}`).join(" · ")}
          </T>
        ) : null}
        <T>
          <Text style={{ color: C.mute }}>Passengers: </Text>
          {`${flightLegs.length > 1 ? flightLegs.map((_, i) => paxOfLeg(i) || "—").join(" / ") : passengers || "—"} · ${bagsText(bags) || "no luggage"}${Number(luggageWeight) > 0 ? ` · ≈ ${luggageWeight} kg` : ""}${
            oversize ? ` · ${oversize}` : ""
          }${hasPets ? ` · ${pets.length} pet${pets.length === 1 ? "" : "s"} (leg ${petLegIdx.map((i) => i + 1).join(", ")})` : ""}${hasWeapons ? ` · weapons (leg ${weaponLegIdx.map((i) => i + 1).join(", ")})` : ""}`}
        </T>
        <T>
          <Text style={{ color: C.mute }}>Services: </Text>
          {[
            ground.some((g) => g.selected) || groundExtra.length ? "ground transport" : "",
            heli.some((h) => h.selected) || heliExtra.length ? "helicopter" : "",
            catering ? "catering" : "",
            deicing ? "de-icing protection" : "",
            meetAssist ? "meet & assist" : ""
          ]
            .filter(Boolean)
            .join(", ") || "none"}
        </T>
      </Box>
      <Field label="Note to the desk (optional)" value={notes} onChangeText={setNotes} multiline rows={3} />
      <T>
        This request uses <Text style={{ fontWeight: "700" }}>{`${tokenCost} token${tokenCost === 1 ? "" : "s"}`}</Text> (1 per leg).
        {balance !== null ? ` Your balance: ${balance}.` : ""}
      </T>
      {practice ? (
        <Notice tone="warn" style={{ marginTop: 10 }}>
          <T>
            Practice account: requests are not sent, and no tokens are used. <LinkText onPress={() => router.push("/documents")}>Sign the Curator agreement</LinkText>
          </T>
        </Notice>
      ) : null}
    </View>
  );

  const body = [step1, step2, step3, step4, step5, step6][step - 1];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.cream }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, backgroundColor: C.white, borderBottomWidth: 1, borderBottomColor: C.line }} contentContainerStyle={{ padding: 10, gap: 8 }}>
        {STEPS.map((label, i) => {
          const n = i + 1;
          const on = n === step;
          const done = n < step;
          return (
            <Pressable key={label} onPress={() => go(n)} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, backgroundColor: on ? C.nav : done ? C.greenTint : C.bg }}>
              <Text style={{ fontWeight: "700", color: on ? C.white : done ? C.green : C.sub, fontSize: 12 }}>{done ? "✓" : n}</Text>
              <Text style={{ color: on ? C.white : C.ink, fontSize: 13 }}>{label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <Mu style={{ marginBottom: 8 }}>
          {step === 1 ? "Pick an existing client; details fill in automatically." : `Step ${step} of 6${client ? ` · ${client.name}` : ""}`} ·{" "}
          <LinkText onPress={() => router.push("/estimate")}>Price estimate</LinkText>
        </Mu>
        <Card>{body}</Card>
        {error ? (
          <Notice tone="bad">
            <T style={{ color: C.red }}>
              {error} {needTokens ? <LinkText onPress={() => router.push("/tokens")}>Buy tokens</LinkText> : null}
            </T>
          </Notice>
        ) : null}
      </ScrollView>
      <View style={{ flexDirection: "row", justifyContent: "space-between", padding: 12, paddingBottom: 12 + insets.bottom, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.white, gap: 10 }}>
        {step > 1 ? <Button title="Back" onPress={() => go(step - 1)} /> : <View />}
        {step < 6 ? (
          <Button title={`Continue to ${step + 1}`} variant="primary" onPress={() => go(step + 1)} />
        ) : (
          <Button title={sending ? "Sending…" : `Send request · ${tokenCost} token${tokenCost === 1 ? "" : "s"}`} variant="gold" onPress={submit} disabled={sending || practice} />
        )}
      </View>
      <AddClientSheet
        visible={adding}
        onClose={() => setAdding(false)}
        onSaved={(id) => {
          setAdding(false);
          loadClients(id);
        }}
      />
    </KeyboardAvoidingView>
  );
}

