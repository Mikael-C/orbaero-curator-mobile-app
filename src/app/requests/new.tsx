import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, PanResponder, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { emit } from "@/lib/events";
import { backendEstimate, type OptionEstimate } from "@/lib/estimate";
import { CURATOR_RATE_CAP, dayShort, money, plural, todayIso } from "@/lib/format";
import { clearDraft, loadDraft, queueRequest, saveDraft } from "@/lib/outbox";
import { cityName } from "@/lib/places";
import { useTheme } from "@/theme/ThemeProvider";
import { alpha } from "@/theme/tokens";
import { F, type as TY } from "@/theme/typography";
import { AddClientSheet, type CuratorClient } from "@/components/clients";
import { Icon } from "@/components/icons";
import { Rise, RouteArc, useMotion } from "@/components/motion";
import { AirportSearchSheet } from "@/components/sheets";
import { KeyboardSafeView, announceInputFocus, useKeepFocusedInputVisible } from "@/components/keyboard";
import {
  Button,
  Chip,
  ChipRow,
  DateField,
  ErrorBanner,
  Field,
  GradientButton,
  IconButton,
  Label,
  Mu,
  PillButton,
  ProgressSteps,
  SearchInput,
  SegmentedControl,
  Select,
  Sheet,
  Skeleton,
  Stepper,
  TimeField,
  confirm,
  initialsOf,
  toast
} from "@/components/ui";

const TITLES = ["Trip", "Aircraft", "Luggage and extras", "Mark-up and send"];
const CATEGORIES = ["Light", "Midsize", "Super midsize", "Large", "Ultra long range"] as const;
type Category = (typeof CATEGORIES)[number];
const CAT_KEY: Record<Category, string> = { Light: "light", Midsize: "midsize", "Super midsize": "super-midsize", Large: "large", "Ultra long range": "ultra-long-range" };
const CAT_FROM_KEY: Record<string, Category> = { light: "Light", midsize: "Midsize", "super-midsize": "Super midsize", large: "Large", heavy: "Large", "ultra-long-range": "Ultra long range" };
/** The portal still calls Large "Heavy" until its rename (build pack › Data changes); the app shows Large. */
const BACKEND_CATEGORY = (c: Category) => (c === "Large" ? "Heavy" : c);
const FLEX: { label: string; value: string }[] = [
  { label: "Fixed", value: "Fixed" },
  { label: "± 1 h", value: "± 1 hour" },
  { label: "± 2 h", value: "± 2 hours" },
  { label: "± 3 h", value: "± 3 hours" },
  { label: "Same day", value: "Same day" }
];
const SERVICES = ["Ground transport", "Helicopter transfer", "Catering", "De-icing", "Meet and assist"] as const;
const BAGS = [
  { key: "large", label: "Large suitcases" },
  { key: "medium", label: "Medium suitcases" },
  { key: "cabin", label: "Cabin bags" },
  { key: "soft", label: "Soft bags" }
] as const;
type BagKey = (typeof BAGS)[number]["key"];
type TripType = "one_way" | "round_trip" | "multi_leg";
interface Leg {
  from: string;
  to: string;
  date: string;
  time: string;
  flex: string;
}
/** Ground transport on one leg: the Curator says which transfer is needed and where (the desk no longer guesses). */
type GroundKind = "none" | "pickup" | "dropoff" | "both";
interface GroundLeg {
  kind: GroundKind;
  pickup: string;
  dropoff: string;
}
const noGround = (): GroundLeg => ({ kind: "none", pickup: "", dropoff: "" });
const GROUND_KINDS: { value: GroundKind; label: string }[] = [
  { value: "none", label: "None" },
  { value: "pickup", label: "Pick-up" },
  { value: "dropoff", label: "Drop-off" },
  { value: "both", label: "Both" }
];
const needsPickup = (k: GroundKind) => k === "pickup" || k === "both";
const needsDropoff = (k: GroundKind) => k === "dropoff" || k === "both";
interface Option {
  category: Category;
  exact: boolean;
  model: string;
}
interface Draft {
  clientId: string;
  tripType: TripType;
  legs: Leg[];
  ret: Leg;
  passengers: number;
  options: Option[];
  showModel: boolean;
  bags: Record<BagKey, number>;
  pets: boolean;
  petDetails: { species: string; count: number; travels: string };
  weapons: boolean;
  weaponDetails: { type: string; count: number; permit: string };
  services: string[];
  ground: GroundLeg[];
  markup: number;
  note: string;
}

const emptyLeg = (): Leg => ({ from: "", to: "", date: "", time: "", flex: "Fixed" });
const blank = (): Draft => ({
  clientId: "",
  tripType: "one_way",
  legs: [emptyLeg()],
  ret: emptyLeg(),
  passengers: 2,
  options: [{ category: "Light", exact: false, model: "" }],
  showModel: false,
  bags: { large: 0, medium: 0, cabin: 0, soft: 0 },
  pets: false,
  petDetails: { species: "Dog", count: 1, travels: "In cabin" },
  weapons: false,
  weaponDetails: { type: "", count: 1, permit: "" },
  services: [],
  ground: [],
  markup: 8,
  note: ""
});

/** 02 New request in four steps: Trip, Aircraft, Luggage and extras, Mark-up and send (1 token per leg). */
export default function NewRequest() {
  const { p } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<Record<string, string>>();
  const { me, refreshMe } = useAuth();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { ensureVisible, scrollProps } = useKeepFocusedInputVisible(scrollRef);
  const [kb, setKb] = useState(0);
  const onKeyboardInset = useCallback(
    (inset: number) => {
      setKb(inset);
      if (inset > 0) ensureVisible(80);
    },
    [ensureVisible]
  );
  const [step, setStep] = useState(1);
  const [d, setD] = useState<Draft>(() => fromParams(params));
  const [restored, setRestored] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clients, setClients] = useState<CuratorClient[] | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [airport, setAirport] = useState<{ leg: number; side: "from" | "to" } | null>(null);
  const [sending, setSending] = useState(false);
  const [needTokens, setNeedTokens] = useState(false);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  // Drafts saved before per-leg ground transport have no list: every leg starts as "None"
  const groundAt = (i: number): GroundLeg => (Array.isArray(d.ground) && d.ground[i]) || noGround();
  const setGround = (i: number, patch: Partial<GroundLeg>) =>
    setD((x) => {
      const list = Array.isArray(x.ground) ? [...x.ground] : [];
      while (list.length <= i) list.push(noGround());
      list[i] = { ...list[i], ...patch };
      return { ...x, ground: list };
    });

  // Clients, and a draft kept from last time (only when not opened with details)
  const loadClients = async (selectId?: string) => {
    try {
      const res = await api.curator.clients();
      const list: CuratorClient[] = res.data || [];
      setClients(list);
      setClientError(null);
      if (selectId) set({ clientId: selectId });
    } catch (err: any) {
      setClientError(err?.message || "Your clients could not be loaded.");
    }
  };
  useEffect(() => {
    loadClients();
    const fromOutside = Boolean(params.from || params.legs || params.client);
    if (!fromOutside)
      loadDraft<Draft>().then((saved) => {
        if (saved && saved.legs) {
          setD({ ...blank(), ...saved });
          setRestored(true);
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const client = (clients || []).find((c) => c.id === d.clientId) || null;
  const flightLegs: Leg[] = useMemo(() => {
    if (d.tripType === "round_trip") return [d.legs[0], { ...d.ret, from: d.legs[0].to, to: d.legs[0].from }];
    if (d.tripType === "one_way") return [d.legs[0]];
    return d.legs;
  }, [d.tripType, d.legs, d.ret]);
  const tokenCost = flightLegs.length;
  const today = todayIso();
  const bagTotal = BAGS.reduce((a, b) => a + d.bags[b.key], 0);

  const validate = (s: number): string | null => {
    if (s === 1) {
      if (!d.clientId) return "Pick the client first.";
      for (let i = 0; i < flightLegs.length; i++) {
        const l = flightLegs[i];
        if (!l.from || !l.to) return `Leg ${i + 1}: pick both airports.`;
        if (l.from === l.to) return `Leg ${i + 1}: departure and destination are the same.`;
        if (!l.date) return `Leg ${i + 1}: add the date.`;
        if (l.date < today) return `Leg ${i + 1}: dates in the past cannot be requested.`;
        const prev = flightLegs[i - 1];
        if (prev?.date && l.date < prev.date) return `Leg ${i + 1} cannot be dated before leg ${i}.`;
        if (prev?.date && l.date === prev.date && l.time && prev.time && l.time < prev.time) return `Leg ${i + 1} cannot depart before leg ${i}.`;
      }
      if (d.passengers < 1) return "Add the number of passengers.";
    }
    if (s === 3) {
      if (d.weapons && !d.weaponDetails.type.trim()) return "Add the weapon type, or switch Weapons off.";
      if (d.services.includes("Ground transport")) {
        if (!flightLegs.some((_, i) => groundAt(i).kind !== "none")) return "Ground transport: choose a pick-up or drop-off on at least one leg, or switch it off.";
        for (let i = 0; i < flightLegs.length; i++) {
          const g = groundAt(i);
          if (needsPickup(g.kind) && !g.pickup.trim()) return `Ground transport, leg ${i + 1}: add the pick-up location.`;
          if (needsDropoff(g.kind) && !g.dropoff.trim()) return `Ground transport, leg ${i + 1}: add the drop-off location.`;
        }
      }
    }
    if (s === 4 && (d.markup < 0 || d.markup > CURATOR_RATE_CAP)) return `Your mark-up can be at most ${CURATOR_RATE_CAP} %.`;
    return null;
  };

  const go = (target: number) => {
    if (target > step) {
      for (let s = step; s < target; s++) {
        const msg = validate(s);
        if (msg) {
          setError(msg);
          return;
        }
      }
    }
    setError(null);
    setStep(target);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const close = async () => {
    const touched = d.clientId || d.legs.some((l) => l.from || l.to || l.date);
    const leave = () => (router.canGoBack() ? router.back() : router.replace("/"));
    if (!touched) return leave();
    const keep = await confirm("Keep this request as a draft? It opens again next time.", { title: "Close the request", ok: "Keep draft" });
    if (keep) await saveDraft(d);
    else await clearDraft();
    leave();
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (step > 1) go(step - 1);
      else close();
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, d]);

  const payload = () => {
    const legIdx = flightLegs.map((_, i) => i);
    const groundOn = d.services.includes("Ground transport");
    const heliOn = d.services.includes("Helicopter transfer");
    const A = d.options[0];
    return {
      clientId: d.clientId,
      tripType: d.tripType,
      source: "curator",
      legs: flightLegs.map((l) => ({ ...l, pax: d.passengers, pets: d.pets, weapons: d.weapons })),
      passengers: d.passengers,
      aircraftMode: "same",
      legAircraft: flightLegs.map(() => ({ category: BACKEND_CATEGORY(A.category), categoryRule: A.exact ? "exact" : "minimum", model: A.model.trim(), why: "" })),
      options: d.options.map((o) => ({ category: BACKEND_CATEGORY(o.category), categoryLabel: o.category, categoryRule: o.exact ? "exact" : "minimum", model: o.model.trim() })),
      suitcases: d.bags.large + d.bags.medium,
      luggageSizes: { ...d.bags },
      hasPets: d.pets,
      pets: d.pets ? Array.from({ length: Math.max(1, d.petDetails.count) }, () => ({ name: "", species: d.petDetails.species, breed: "", weightKg: 0, travels: d.petDetails.travels, legs: legIdx })) : [],
      hasWeapons: d.weapons,
      weapons: d.weapons ? [{ type: d.weaponDetails.type.trim(), count: Math.max(1, d.weaponDetails.count), permit: d.weaponDetails.permit.trim(), legs: legIdx }] : [],
      ground: {
        enabled: groundOn,
        // Only the legs where the Curator chose a transfer; pick-up = to the departure airport, drop-off = on arrival
        legs: groundOn
          ? flightLegs
              .map((_, i) => ({ g: groundAt(i), i }))
              .filter(({ g }) => g.kind !== "none")
              .map(({ g, i }) => ({
                selected: true,
                leg: i + 1,
                arrival: { enabled: needsDropoff(g.kind), location: needsDropoff(g.kind) ? g.dropoff.trim() : "", vehicle: "Sedan" },
                departure: { enabled: needsPickup(g.kind), location: needsPickup(g.kind) ? g.pickup.trim() : "", vehicle: "Sedan" },
                passengers: d.passengers,
                special: ""
              }))
          : [],
        extra: []
      },
      helicopter: {
        enabled: heliOn,
        legs: flightLegs.map((_, i) => ({ selected: heliOn, passengers: d.passengers, type: "Twin-engine", from: "", to: "", luggage: "", leg: i + 1, when: "on arrival" })),
        extra: []
      },
      catering: d.services.includes("Catering"),
      deicing: d.services.includes("De-icing"),
      meetAssist: d.services.includes("Meet and assist"),
      services: d.services,
      // Only what the Curator wrote: the options (category, "or larger"/"only", model) and each leg's flexibility
      // go to the desk as their own fields and show in the request's Category and Leg rows
      notes: d.note.trim(),
      marginPct: d.markup,
      optionsWanted: d.options.length,
      optionCategories: d.options.length > 1 ? d.options.map((o) => BACKEND_CATEGORY(o.category)) : []
    };
  };

  const submit = async () => {
    for (let s = 1; s <= 4; s++) {
      const msg = validate(s);
      if (msg) {
        setStep(s);
        setError(msg);
        return;
      }
    }
    if (me && !me.agreementSigned) {
      setError("Sign your Curator agreement and acknowledge the code of conduct before your first request.");
      return;
    }
    setSending(true);
    setError(null);
    setNeedTokens(false);
    const body = payload();
    try {
      const created = await api.curator.createRequest(body);
      await clearDraft();
      emit("tokens-changed");
      refreshMe();
      toast(`Request ${created?.data?.requestNumber || ""} sent to the desk · ${plural(tokenCost, "token")} used.`.replace("  ", " "));
      router.replace("/requests");
    } catch (err: any) {
      if (err instanceof ApiError && err.code === "NETWORK") {
        await saveDraft(d);
        await queueRequest(body);
        toast("You are offline. The request is kept and sent as soon as you are back online.");
        router.replace("/requests");
        return;
      }
      if (err?.code === "INSUFFICIENT_TOKENS") setNeedTokens(true);
      setError(err?.message || "The request could not be sent.");
    } finally {
      setSending(false);
    }
  };

  const updateLeg = (i: number, patch: Partial<Leg>) =>
    setD((x) => ({
      ...x,
      legs: x.legs.map((l, j) => {
        if (j === i) return { ...l, ...patch };
        if (j === i + 1 && patch.to !== undefined && (!l.from || l.from === x.legs[i].to)) return { ...l, from: patch.to };
        return l;
      })
    }));
  const setTrip = (t: TripType) =>
    setD((x) => ({ ...x, tripType: t, legs: t === "multi_leg" && x.legs.length < 2 ? [x.legs[0], { ...emptyLeg(), from: x.legs[0].to }] : t === "multi_leg" ? x.legs : [x.legs[0]] }));
  const setOptionCount = (n: number) =>
    setD((x) => ({ ...x, options: Array.from({ length: n }, (_, i) => x.options[i] || { category: CATEGORIES[Math.min(i, 4)], exact: false, model: "" }) }));
  const updateOption = (i: number, patch: Partial<Option>) => setD((x) => ({ ...x, options: x.options.map((o, j) => (j === i ? { ...o, ...patch } : o)) }));

  /* ───────────── step 1 · Trip ───────────── */
  const routeCard = (i: number, l: Leg, title?: string) => (
    <LinearGradient key={i} colors={[p.heroFrom, p.scheme === "dark" ? "#101830" : p.heroTo]} start={{ x: 0, y: 0 }} end={{ x: 0.4, y: 1 }} style={{ borderRadius: 24, padding: 16, borderWidth: p.scheme === "light" ? 1 : 0, borderColor: p.border }}>
      {title ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <Text style={[TY.label, { color: p.textMuted }]}>{title}</Text>
          {d.tripType === "multi_leg" && d.legs.length > 2 ? <PillButton title="Remove" tone="muted" onPress={() => set({ legs: d.legs.filter((_, j) => j !== i) })} /> : null}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Pressable onPress={() => setAirport({ leg: i, side: "from" })} accessibilityRole="button" accessibilityLabel={`From: ${l.from || "choose"}`} style={{ flex: 1, minHeight: 44 }}>
          <Text style={[TY.label, { color: p.textMuted, letterSpacing: 1.1 }]}>From</Text>
          <Text style={{ fontFamily: F.sora700, fontSize: 30, color: l.from ? p.text : p.locked }}>{l.from || "ICAO"}</Text>
          <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }} numberOfLines={1}>
            {l.from ? cityName(l.from) || " " : "Tap to choose"}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => updateLeg(i, { from: l.to, to: l.from })}
          accessibilityRole="button"
          accessibilityLabel="Swap airports"
          style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: alpha(p.gold, 0.4), backgroundColor: p.background, alignItems: "center", justifyContent: "center" }}
        >
          <Icon name="swap" size={18} color={p.gold} strokeWidth={2} />
        </Pressable>
        <Pressable onPress={() => setAirport({ leg: i, side: "to" })} accessibilityRole="button" accessibilityLabel={`To: ${l.to || "choose"}`} style={{ flex: 1, minHeight: 44, alignItems: "flex-end" }}>
          <Text style={[TY.label, { color: p.textMuted, letterSpacing: 1.1 }]}>To</Text>
          <Text style={{ fontFamily: F.sora700, fontSize: 30, color: l.to ? p.text : p.locked }}>{l.to || "ICAO"}</Text>
          <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }} numberOfLines={1}>
            {l.to ? cityName(l.to) || " " : "Tap to choose"}
          </Text>
        </Pressable>
      </View>
      <View style={{ marginTop: 6 }}>
        <RouteArc width={width - 40 - 32} height={26} baseline={0.85} lift={1.23} plane={false} dashedTrack={false} drawMs={1400} strokeWidth={2} dotRadius={4} endColor={p.sky} />
      </View>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
        <DateField
          label={`Date · leg ${i + 1}`}
          value={l.date}
          min={i > 0 && flightLegs[i - 1]?.date && flightLegs[i - 1].date > today ? flightLegs[i - 1].date : today}
          onChange={(v) => (i === 1 && d.tripType === "round_trip" ? set({ ret: { ...d.ret, date: v } }) : updateLeg(i, { date: v }))}
          style={{ flex: 1 }}
          renderTrigger={(open, shown) => (
            <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Date: ${shown || "not set"}`} style={{ minHeight: 52, borderRadius: 14, backgroundColor: p.background, paddingHorizontal: 12, paddingVertical: 8 }}>
              <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted }}>Date</Text>
              <Text style={{ fontFamily: F.body600, fontSize: 14, color: l.date ? p.text : p.textMuted }}>{l.date ? dayShort(l.date) : "Choose"}</Text>
            </Pressable>
          )}
        />
        <TimeField
          label={`Departure (local) · leg ${i + 1}`}
          value={l.time}
          onChange={(v) => (i === 1 && d.tripType === "round_trip" ? set({ ret: { ...d.ret, time: v } }) : updateLeg(i, { time: v }))}
          style={{ flex: 1 }}
          renderTrigger={(open) => (
            <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Departure local time: ${l.time || "not set"}`} style={{ minHeight: 52, borderRadius: 14, backgroundColor: p.background, paddingHorizontal: 12, paddingVertical: 8 }}>
              <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted }}>Departure (local)</Text>
              <Text style={{ fontFamily: F.body600, fontSize: 14, color: l.time ? p.text : p.textMuted }}>{l.time || "Any time"}</Text>
            </Pressable>
          )}
        />
      </View>
      <ChipRow style={{ marginTop: 10, marginHorizontal: -20 }}>
        {FLEX.map((f) => (
          <Chip
            key={f.value}
            label={f.label}
            on={l.flex === f.value}
            onPress={() => (i === 1 && d.tripType === "round_trip" ? set({ ret: { ...d.ret, flex: f.value } }) : updateLeg(i, { flex: f.value }))}
          />
        ))}
      </ChipRow>
    </LinearGradient>
  );

  const step1 = (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingLeft: 12, paddingRight: 8, borderRadius: 16, backgroundColor: p.surface }}>
        {client ? (
          <>
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: p.surface2, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontFamily: F.body700, fontSize: 12, color: p.sky }}>{initialsOf(client.name)}</Text>
            </View>
            <Text style={{ flex: 1, fontFamily: F.body500, fontSize: 13, color: p.text }} numberOfLines={1}>
              <Text style={{ fontFamily: F.body700 }}>{client.name}</Text>
              {client.authorisedPerson ? <Text style={{ color: p.textMuted }}>{` · ${client.authorisedPerson}`}</Text> : null}
            </Text>
            <PillButton title="Change" tone="muted" onPress={() => setPicking(true)} style={{ minHeight: 40 }} />
          </>
        ) : (
          <>
            <Icon name="clients" size={20} color={p.sky} />
            <Text style={{ flex: 1, fontFamily: F.body600, fontSize: 13, color: p.textMuted }}>Who is the client?</Text>
            <PillButton title="Pick client" onPress={() => setPicking(true)} style={{ minHeight: 40 }} />
            <PillButton title="+ Add" tone="muted" onPress={() => setAdding(true)} style={{ minHeight: 40 }} />
          </>
        )}
      </View>
      {clientError ? <ErrorBanner text={clientError} onRetry={() => loadClients()} /> : null}
      <SegmentedControl
        value={d.tripType}
        onChange={setTrip}
        options={[
          { value: "one_way", label: "One way" },
          { value: "round_trip", label: "Round trip" },
          { value: "multi_leg", label: "Multi-leg" }
        ]}
      />
      {d.tripType === "round_trip" ? (
        <>
          {routeCard(0, d.legs[0], "Outbound")}
          {routeCard(1, flightLegs[1], `Return · ${d.legs[0].to || "—"} → ${d.legs[0].from || "—"}`)}
        </>
      ) : d.tripType === "multi_leg" ? (
        <>
          {d.legs.map((l, i) => routeCard(i, l, `Leg ${i + 1}`))}
          <Button title="+ Add leg" variant="outline" onPress={() => set({ legs: [...d.legs, { ...emptyLeg(), from: d.legs[d.legs.length - 1].to }] })} />
        </>
      ) : (
        routeCard(0, d.legs[0])
      )}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 10, paddingLeft: 16, paddingRight: 12, borderRadius: 20, backgroundColor: p.surface }}>
        <Text style={{ fontFamily: F.body600, fontSize: 14, color: p.text }}>Passengers</Text>
        <Stepper value={d.passengers} onChange={(v) => set({ passengers: v })} min={1} max={19} label="passenger" />
      </View>
    </View>
  );

  /* ───────────── step 2 · Aircraft ───────────── */
  const step2 = (
    <View style={{ gap: 14 }}>
      <Text style={{ fontFamily: F.body600, fontSize: 13, color: p.textMuted }}>Options for the client to compare</Text>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {[1, 2, 3, 4].map((n) => {
          const on = d.options.length === n;
          return (
            <Pressable
              key={n}
              onPress={() => setOptionCount(n)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${n} option${n === 1 ? "" : "s"}`}
              style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: on ? p.gold : p.surface }}
            >
              <Text style={{ fontFamily: F.body700, fontSize: 13, color: on ? p.onGold : p.textMuted }}>{n}</Text>
            </Pressable>
          );
        })}
      </View>
      {d.options.map((o, i) => {
        const sel = CATEGORIES.indexOf(o.category);
        return (
          <View key={i} style={{ borderRadius: 22, backgroundColor: p.surface, padding: 14, gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <LinearGradient colors={[p.gold, p.amber]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 30, height: 30, borderRadius: 10, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontFamily: F.sora700, fontSize: 14, color: p.onGold }}>{"ABCD"[i]}</Text>
              </LinearGradient>
              <Text style={{ fontFamily: F.body700, fontSize: 14, color: p.text }}>Option {"ABCD"[i]}</Text>
              <Text style={{ marginLeft: "auto", fontFamily: F.body500, fontSize: 12, color: p.textMuted }}>{o.exact ? `${o.category} only` : `${o.category} or larger`}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {CATEGORIES.map((c, j) => {
                const on = j === sel;
                const also = !o.exact && j > sel;
                const sub = on ? (o.exact ? "Only" : "Minimum") : also ? "Also OK" : "";
                const inner = (
                  <>
                    <Icon name="plane" size={20} color={on ? p.onGold : also ? p.goldText : p.textMuted} />
                    <Text style={{ fontFamily: F.body700, fontSize: 12, marginTop: 4, color: on ? p.onGold : also ? p.goldText : p.textMuted }}>{c}</Text>
                    <Text style={{ fontFamily: F.body700, fontSize: 10, minHeight: 13, opacity: 0.85, color: on ? p.onGold : also ? p.goldText : p.textMuted }}>{sub}</Text>
                  </>
                );
                return (
                  <Pressable key={c} onPress={() => updateOption(i, { category: c })} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${c}${sub ? `, ${sub}` : ""}`}>
                    {on ? (
                      <LinearGradient colors={[p.gold, p.amber]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ minWidth: 96, padding: 10, paddingHorizontal: 12, borderRadius: 16 }}>
                        {inner}
                      </LinearGradient>
                    ) : (
                      <View
                        style={{
                          minWidth: 96,
                          padding: 10,
                          paddingHorizontal: 12,
                          borderRadius: 16,
                          backgroundColor: also ? alpha(p.gold, 0.12) : p.background,
                          borderWidth: 1,
                          borderColor: also ? alpha(p.gold, 0.45) : p.divider
                        }}
                      >
                        {inner}
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={{ flexDirection: "row", gap: 4, padding: 4, borderRadius: 12, backgroundColor: p.background }} accessibilityRole="radiogroup">
              {[
                { label: "Minimum", exact: false },
                { label: "This category only", exact: true }
              ].map((m) => (
                <Pressable
                  key={m.label}
                  onPress={() => updateOption(i, { exact: m.exact })}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: o.exact === m.exact }}
                  style={{ flex: 1, minHeight: 38, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: o.exact === m.exact ? p.surface2 : "transparent" }}
                >
                  <Text style={{ fontFamily: F.body700, fontSize: 12, color: o.exact === m.exact ? p.text : p.textMuted }}>{m.label}</Text>
                </Pressable>
              ))}
            </View>
            {d.showModel ? (
              <Field value={o.model} onChangeText={(v) => updateOption(i, { model: v })} placeholder={`Preferred model for option ${"ABCD"[i]} (optional)`} style={{ marginBottom: 0 }} />
            ) : null}
          </View>
        );
      })}
      {!d.showModel ? (
        <Pressable onPress={() => set({ showModel: true })} accessibilityRole="button" style={{ minHeight: 52, borderRadius: 18, borderWidth: 1.5, borderStyle: "dashed", borderColor: p.divider, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontFamily: F.body600, fontSize: 13, color: p.textMuted }}>+ Preferred model</Text>
        </Pressable>
      ) : null}
    </View>
  );

  /* ───────────── step 3 · Luggage and extras ───────────── */
  const tile = (on: boolean) => ({
    flex: 1,
    minHeight: 56,
    borderRadius: 18,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    borderWidth: 1.5,
    borderColor: on ? p.sky : p.divider,
    backgroundColor: on ? alpha(p.sky, 0.16) : p.surface
  });
  const step3 = (
    <View style={{ gap: 14 }}>
      <Text style={[TY.section, { color: p.text }]}>Luggage</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {BAGS.map((b) => (
          <View key={b.key} style={{ width: "48.5%", borderRadius: 20, backgroundColor: p.surface, padding: 12, gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon name="bag" size={22} color={p.sky} />
              <Text style={{ fontFamily: F.body700, fontSize: 13, color: p.text, flexShrink: 1 }}>{b.label}</Text>
            </View>
            <Stepper value={d.bags[b.key]} onChange={(v) => set({ bags: { ...d.bags, [b.key]: v } })} max={40} label={b.label.toLowerCase()} size={22} plusTone="soft" />
          </View>
        ))}
      </View>
      <Text style={[TY.section, { color: p.text, marginTop: 4 }]}>On board</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable onPress={() => set({ pets: !d.pets })} accessibilityRole="switch" accessibilityState={{ checked: d.pets }} style={tile(d.pets)}>
          <Text style={{ fontFamily: F.body700, fontSize: 14, color: d.pets ? p.sky : p.textMuted }}>Pets</Text>
        </Pressable>
        <Pressable onPress={() => set({ weapons: !d.weapons })} accessibilityRole="switch" accessibilityState={{ checked: d.weapons }} style={tile(d.weapons)}>
          <Text style={{ fontFamily: F.body700, fontSize: 14, color: d.weapons ? p.sky : p.textMuted }}>Weapons</Text>
        </Pressable>
      </View>
      {d.pets ? (
        <Rise>
          <View style={{ borderRadius: 18, backgroundColor: p.surface, padding: 14, gap: 4 }}>
            <Select label="Pet" value={d.petDetails.species} onChange={(v) => set({ petDetails: { ...d.petDetails, species: v } })} options={["Dog", "Cat", "Bird", "Other"].map((x) => ({ label: x, value: x }))} />
            <Select label="Travels" value={d.petDetails.travels} onChange={(v) => set({ petDetails: { ...d.petDetails, travels: v } })} options={["In cabin", "Carrier", "Hold"].map((x) => ({ label: x, value: x }))} />
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontFamily: F.body600, fontSize: 13, color: p.text }}>How many</Text>
              <Stepper value={d.petDetails.count} onChange={(v) => set({ petDetails: { ...d.petDetails, count: v } })} min={1} max={6} label="pet" size={20} plusTone="soft" />
            </View>
          </View>
        </Rise>
      ) : null}
      {d.weapons ? (
        <Rise>
          <View style={{ borderRadius: 18, backgroundColor: p.surface, padding: 14 }}>
            <Field label="Weapon type" value={d.weaponDetails.type} onChangeText={(v) => set({ weaponDetails: { ...d.weaponDetails, type: v } })} placeholder="e.g. Hunting rifle" />
            <Field label="Permit number (optional)" value={d.weaponDetails.permit} onChangeText={(v) => set({ weaponDetails: { ...d.weaponDetails, permit: v } })} />
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontFamily: F.body600, fontSize: 13, color: p.text }}>How many</Text>
              <Stepper value={d.weaponDetails.count} onChange={(v) => set({ weaponDetails: { ...d.weaponDetails, count: v } })} min={1} max={10} label="weapon" size={20} plusTone="soft" />
            </View>
            <Mu style={{ marginTop: 8 }}>The desk arranges the declarations with the operator and the airports.</Mu>
          </View>
        </Rise>
      ) : null}
      <Text style={[TY.section, { color: p.text, marginTop: 4 }]}>Services</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {SERVICES.map((sv) => {
          const on = d.services.includes(sv);
          return <Chip key={sv} label={sv} on={on} onPress={() => set({ services: on ? d.services.filter((x) => x !== sv) : [...d.services, sv] })} />;
        })}
      </View>
      {d.services.includes("Ground transport") ? (
        <Rise>
          <View style={{ gap: 10 }}>
            <Text style={[TY.section, { color: p.text, marginTop: 4 }]}>Ground transport</Text>
            <Mu>For each leg, choose what the client needs and add where.</Mu>
            {flightLegs.map((l, i) => {
              const g = groundAt(i);
              return (
                <View key={i} style={{ borderRadius: 18, backgroundColor: p.surface, padding: 14, gap: 10 }}>
                  <Text style={{ fontFamily: F.body700, fontSize: 14, color: p.text }}>{`Leg ${i + 1} · ${l.from || "—"} → ${l.to || "—"}`}</Text>
                  <SegmentedControl options={GROUND_KINDS} value={g.kind} onChange={(v) => setGround(i, { kind: v })} soft style={{ backgroundColor: p.background }} />
                  {needsPickup(g.kind) ? (
                    <Field
                      label={`Pick-up · to ${l.from || "the departure airport"}`}
                      value={g.pickup}
                      onChangeText={(v) => setGround(i, { pickup: v })}
                      placeholder="Hotel or address"
                      style={{ marginBottom: needsDropoff(g.kind) ? 4 : 0 }}
                    />
                  ) : null}
                  {needsDropoff(g.kind) ? (
                    <Field
                      label={`Drop-off · on arrival at ${l.to || "the destination"}`}
                      value={g.dropoff}
                      onChangeText={(v) => setGround(i, { dropoff: v })}
                      placeholder="Hotel or address"
                      style={{ marginBottom: 0 }}
                    />
                  ) : null}
                </View>
              );
            })}
          </View>
        </Rise>
      ) : null}
      {d.services.length ? <Mu>Services carry no Curator mark-up. Add any other wishes in the note on the last step.</Mu> : null}
    </View>
  );

  /* ───────────── step 4 · Mark-up and send ───────────── */
  const step4 = (
    <View style={{ gap: 14 }}>
      <LinearGradient colors={[p.heroFrom, p.scheme === "dark" ? "#101830" : p.heroTo]} start={{ x: 0, y: 0 }} end={{ x: 0.4, y: 1 }} style={{ borderRadius: 24, padding: 18, gap: 12, borderWidth: p.scheme === "light" ? 1 : 0, borderColor: p.border }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
          <Text style={[TY.label, { color: p.textMuted }]}>Your mark-up</Text>
          <Text style={{ fontFamily: F.sora700, fontSize: 40, color: p.goldText }}>{d.markup % 1 ? d.markup.toFixed(1) : d.markup}%</Text>
        </View>
        <MarkupSlider value={d.markup} onChange={(v) => set({ markup: v })} />
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted }}>0%</Text>
          <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted }}>Max {CURATOR_RATE_CAP}%</Text>
        </View>
      </LinearGradient>

      <View style={{ borderRadius: 22, backgroundColor: p.surface, overflow: "hidden" }}>
        <View style={{ paddingVertical: 14, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={{ fontFamily: F.sora700, fontSize: 22, color: p.text }}>{flightLegs[0]?.from || "—"}</Text>
          <Text style={{ fontSize: 14, color: p.gold }}>{d.tripType === "round_trip" ? "⇄" : "✈"}</Text>
          <Text style={{ fontFamily: F.sora700, fontSize: 22, color: p.text }}>{d.tripType === "multi_leg" ? flightLegs[flightLegs.length - 1]?.to : flightLegs[0]?.to || "—"}</Text>
          <Text style={{ marginLeft: "auto", fontFamily: F.body600, fontSize: 12, color: p.textMuted }}>
            {flightLegs[0]?.date ? dayShort(flightLegs[0].date) : ""}
            {flightLegs[0]?.time ? ` · ${flightLegs[0].time}` : ""}
          </Text>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", borderTopWidth: 1, borderStyle: "dashed", borderTopColor: p.divider }}>
          {[
            ["Client", client?.name || "—"],
            ["Passengers", `${d.passengers} · ${plural(bagTotal, "bag")}`],
            ["Options", d.options.map((o) => `${o.category}${o.exact ? "" : "+"}`).join(" · ")],
            ["Services", d.services.length ? d.services.join(", ") : "None"]
          ].map(([k, v]) => (
            <View key={k} style={{ width: "50%", paddingVertical: 10, paddingHorizontal: 16 }}>
              <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted }}>{k}</Text>
              <Text style={{ fontFamily: F.body600, fontSize: 13, color: p.text, marginTop: 2 }} numberOfLines={2}>
                {v}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <EstimateCard draft={d} flightLegs={flightLegs} bagTotal={bagTotal} />

      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, paddingHorizontal: 14, paddingVertical: 4, minHeight: 52, borderRadius: 16, backgroundColor: p.surface }}>
        <View style={{ paddingTop: 16 }}>
          <Icon name="message" size={18} color={p.textMuted} />
        </View>
        <TextInput
          value={d.note}
          onChangeText={(v) => set({ note: v })}
          placeholder="Note to the desk"
          placeholderTextColor={p.textMuted}
          onFocus={announceInputFocus}
          multiline
          accessibilityLabel="Note to the desk"
          style={{ flex: 1, minHeight: 44, maxHeight: 140, paddingTop: 14, paddingBottom: 10, fontFamily: F.body500, fontSize: 14, color: p.text }}
        />
      </View>
      {me && !me.agreementSigned ? (
        <ErrorBanner text="Sign your Curator agreement and acknowledge the code of conduct before your first request." onRetry={undefined} />
      ) : null}
      {me && me.agreementSigned && me.tokens < tokenCost ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Mu style={{ flex: 1 }}>{`You have ${plural(me.tokens, "token")}; this request needs ${tokenCost}.`}</Mu>
          <PillButton title="Buy tokens" onPress={() => router.push("/wallet")} />
        </View>
      ) : null}
    </View>
  );

  const stepView = [step1, step2, step3, step4][step - 1];
  const blocked = Boolean(me && !me.agreementSigned);

  return (
    <KeyboardSafeView style={{ flex: 1, backgroundColor: p.background }} onInset={onKeyboardInset}>
      <ScrollView
        ref={scrollRef}
        {...scrollProps}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: kb > 0 ? 32 : 130 + insets.bottom, gap: 16 }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <IconButton icon="close" label="Close" onPress={close} />
          <View style={{ flex: 1 }}>
            <Text style={[TY.label, { color: p.textMuted, letterSpacing: 1.6 }]}>New request · {step} of 4</Text>
            <Text style={[TY.heading, { color: p.text, marginTop: 2 }]} accessibilityRole="header">
              {TITLES[step - 1]}
            </Text>
          </View>
          <View style={{ height: 32, paddingHorizontal: 10, borderRadius: 16, backgroundColor: alpha(p.gold, 0.14), justifyContent: "center" }} accessibilityLabel={`Costs ${plural(tokenCost, "token")}`}>
            <Text style={{ fontFamily: F.mono700, fontSize: 12, color: p.goldText }}>{plural(tokenCost, "token")}</Text>
          </View>
        </View>
        <ProgressSteps count={4} current={step} />
        {restored && step === 1 ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Mu style={{ flex: 1 }}>Your draft is back where you left it.</Mu>
            <PillButton
              title="Start over"
              tone="muted"
              onPress={() => {
                setD(blank());
                setRestored(false);
                clearDraft();
              }}
            />
          </View>
        ) : null}
        {error ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 16, backgroundColor: alpha(p.amber, 0.14) }} accessibilityRole="alert">
            <Icon name="alert" size={18} color={p.amber} strokeWidth={2} />
            <Text style={{ flex: 1, fontFamily: F.body600, fontSize: 13, color: p.text }}>{error}</Text>
            {needTokens ? <PillButton title="Buy tokens" onPress={() => router.push("/wallet")} /> : null}
            {blocked && step === 4 ? <PillButton title="Sign" onPress={() => router.push("/profile?tab=documents")} /> : null}
          </View>
        ) : null}
        <Rise key={step}>{stepView}</Rise>
      </ScrollView>

      {/* The step buttons step aside while the keyboard is open, so they never sit on the field being typed in */}
      {kb > 0 ? null : (
      <LinearGradient
          pointerEvents="box-none"
          colors={[alpha(p.background, 0), p.background]}
          locations={[0, 0.3]}
          style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: 14, paddingHorizontal: 20, paddingBottom: 14 + insets.bottom, flexDirection: "row", gap: 10 }}
        >
          {step > 1 ? (
            <Pressable
              onPress={() => go(step - 1)}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={{ width: 56, height: 56, borderRadius: 20, borderWidth: 1, borderColor: alpha(p.text, 0.12), backgroundColor: p.surface, alignItems: "center", justifyContent: "center" }}
            >
              <Icon name="back" size={20} color={p.text} strokeWidth={2.2} />
            </Pressable>
          ) : null}
          {step < 4 ? (
            <GradientButton title="Continue" icon="arrow" onPress={() => go(step + 1)} style={{ flex: 1 }} />
          ) : blocked ? (
            <GradientButton title="Sign the agreement first" onPress={() => router.push("/profile?tab=documents")} style={{ flex: 1 }} />
          ) : (
            <GradientButton title={sending ? "Sending…" : `Send request · ${plural(tokenCost, "token")}`} icon="plane" glow onPress={submit} disabled={sending} busy={sending} style={{ flex: 1 }} />
          )}
        </LinearGradient>
      )}

      <AirportSearchSheet
        visible={Boolean(airport)}
        title={airport?.side === "to" ? "Where to? City or ICAO" : "Where from? City or ICAO"}
        onClose={() => setAirport(null)}
        onPick={(icao) => {
          if (!airport) return;
          if (d.tripType === "round_trip" && airport.leg === 1) {
            // The return leg mirrors the outbound
            updateLeg(0, airport.side === "from" ? { to: icao } : { from: icao });
          } else updateLeg(airport.leg, { [airport.side]: icao } as Partial<Leg>);
        }}
      />
      <ClientPicker
        visible={picking}
        clients={clients}
        selected={d.clientId}
        onClose={() => setPicking(false)}
        onPick={(id) => {
          set({ clientId: id });
          setPicking(false);
        }}
        onAdd={() => {
          setPicking(false);
          setAdding(true);
        }}
      />
      <AddClientSheet
        visible={adding}
        onClose={() => setAdding(false)}
        onSaved={(id) => {
          setAdding(false);
          loadClients(id);
        }}
      />
    </KeyboardSafeView>
  );
}

/** Opened from an estimate, a client page or "Request again" with details in the link. */
function fromParams(params: Record<string, string>): Draft {
  const d = blank();
  if (params.client) d.clientId = String(params.client);
  const cat = CAT_FROM_KEY[String(params.category || "").toLowerCase()];
  if (cat) d.options = [{ category: cat, exact: false, model: "" }];
  if (params.pax && Number(params.pax) > 0) d.passengers = Math.min(19, Number(params.pax));
  if (params.legs) {
    try {
      const parsed = JSON.parse(String(params.legs));
      if (Array.isArray(parsed) && parsed.length) {
        d.tripType = parsed.length > 1 ? "multi_leg" : "one_way";
        d.legs = parsed.map((l: any) => ({ ...emptyLeg(), from: String(l.from || "").toUpperCase(), to: String(l.to || "").toUpperCase(), date: String(l.date || ""), time: String(l.time || "") }));
        if (d.legs.length === 1) d.tripType = "one_way";
        return d;
      }
    } catch {
      /* ignore a broken link */
    }
  }
  if (params.from || params.to) {
    d.legs = [{ ...emptyLeg(), from: String(params.from || "").toUpperCase(), to: String(params.to || "").toUpperCase(), date: String(params.date || ""), time: String(params.time || "") }];
    d.tripType = params.trip === "return" || params.trip === "round_trip" ? "round_trip" : "one_way";
  }
  return d;
}

/** Mark-up slider 0–12 % in 0.5 steps (drag, tap, or screen-reader increment / decrement). */
function MarkupSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const { p } = useTheme();
  const [w, setW] = useState(0);
  const wRef = useRef(0);
  const toValue = (x: number) => Math.round(Math.max(0, Math.min(1, x / Math.max(1, wRef.current))) * CURATOR_RATE_CAP * 2) / 2;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => onChange(toValue(e.nativeEvent.locationX)),
      onPanResponderMove: (e) => onChange(toValue(e.nativeEvent.locationX))
    })
  ).current;
  const pct = value / CURATOR_RATE_CAP;
  return (
    <View
      onLayout={(e) => {
        setW(e.nativeEvent.layout.width);
        wRef.current = e.nativeEvent.layout.width;
      }}
      style={{ height: 44, justifyContent: "center" }}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Mark-up percentage"
      accessibilityValue={{ min: 0, max: CURATOR_RATE_CAP, now: value, text: `${value} percent` }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => onChange(Math.max(0, Math.min(CURATOR_RATE_CAP, value + (e.nativeEvent.actionName === "increment" ? 0.5 : -0.5))))}
      {...pan.panHandlers}
    >
      <View pointerEvents="none" style={{ height: 8, borderRadius: 4, backgroundColor: p.track, overflow: "hidden" }}>
        <LinearGradient colors={[p.gold, p.amber]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${pct * 100}%`, height: 8 }} />
      </View>
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: Math.max(0, pct * w - 15),
          width: 30,
          height: 30,
          borderRadius: 15,
          backgroundColor: "#F4F1EA",
          borderWidth: 4,
          borderColor: p.gold,
          shadowColor: "#000",
          shadowOpacity: 0.4,
          shadowRadius: 6,
          shadowOffset: { width: 0, height: 4 },
          elevation: 4
        }}
      />
    </View>
  );
}

/** Estimated client price per option; recalculated when any detail changes. Free, no token. */
function EstimateCard({ draft: d, flightLegs, bagTotal }: { draft: Draft; flightLegs: Leg[]; bagTotal: number }) {
  const { p } = useTheme();
  const motion = useMotion();
  const [rows, setRows] = useState<OptionEstimate[] | null>(null);
  const [loading, setLoading] = useState(false);
  const key = JSON.stringify([flightLegs.map((l) => [l.from, l.to, l.date, l.time]), d.tripType, d.passengers, d.options, d.bags, d.pets, d.weapons, d.services, d.markup]);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    const t = setTimeout(() => {
      backendEstimate
        .estimate({
          legs: flightLegs,
          tripType: d.tripType,
          passengers: d.passengers,
          options: d.options.map((o) => ({ category: o.category, key: CAT_KEY[o.category], exact: o.exact })),
          bags: d.bags,
          pets: d.pets,
          weapons: d.weapons,
          services: d.services,
          markupPct: d.markup
        })
        .then((r) => alive && setRows(r))
        .catch(() => alive && setRows(null))
        .finally(() => alive && setLoading(false));
    }, 350);
    return () => {
      alive = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const basis = [
    flightLegs.length ? `${flightLegs[0].from} → ${flightLegs[flightLegs.length - 1].to}${d.tripType === "round_trip" ? " return" : ""}` : "",
    `${d.passengers} pax`,
    plural(bagTotal, "bag"),
    d.pets ? "pets" : "",
    d.weapons ? "weapons" : "",
    ...d.services,
    `${d.markup}% mark-up`
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <View style={{ borderRadius: 22, backgroundColor: p.surface, borderWidth: 1, borderStyle: "dashed", borderColor: alpha(p.sky, 0.45), padding: 16, gap: 10, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ fontFamily: F.body600, fontSize: 11, letterSpacing: 1.3, textTransform: "uppercase", color: p.sky }}>Estimated client price</Text>
        <Text style={{ fontFamily: F.body700, fontSize: 11, color: p.textMuted }}>Free · no token</Text>
      </View>
      {d.options.map((o, i) => {
        const r = rows?.[i];
        const text =
          r && r.low !== null
            ? r.high !== null && r.high !== r.low
              ? `${money(r.low, r.currency)}–${money(r.high, r.currency).replace(/^[^\d]+/, "")}`
              : money(r.low, r.currency)
            : loading
              ? "…"
              : flightLegs[0]?.from && flightLegs[0]?.to
                ? "Priced by the desk"
                : "Pick the airports";
        return (
          <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ width: 26, height: 26, borderRadius: 8, backgroundColor: p.surface2, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontFamily: F.sora700, fontSize: 12, color: p.goldText }}>{"ABCD"[i]}</Text>
            </View>
            <Text style={{ flex: 1, fontFamily: F.body500, fontSize: 13, color: p.textMuted }}>{o.exact ? `${o.category} only` : `${o.category} or larger`}</Text>
            <Text style={{ fontFamily: F.sora700, fontSize: 16, color: p.text, opacity: loading && motion ? 0.5 : 1 }}>{text}</Text>
          </View>
        );
      })}
      <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted, borderTopWidth: 1, borderTopColor: p.border, paddingTop: 8 }}>
        Based on {basis}
        {rows?.some((x) => x?.indicative) ? " · indicative range from market rates" : ""}
      </Text>
    </View>
  );
}

/** Pick a client: search and a list; Add client as a button (no text links). */
function ClientPicker({
  visible,
  clients,
  selected,
  onClose,
  onPick,
  onAdd
}: {
  visible: boolean;
  clients: CuratorClient[] | null;
  selected: string;
  onClose: () => void;
  onPick: (id: string) => void;
  onAdd: () => void;
}) {
  const { p } = useTheme();
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (clients || []).filter((c) => !t || [c.name, c.authorisedPerson, c.assistant, c.email].some((v) => String(v || "").toLowerCase().includes(t)));
  }, [clients, q]);
  return (
    <Sheet visible={visible} title="Who is the client?" onClose={onClose} full scroll={false}>
      <SearchInput value={q} onChangeText={setQ} placeholder="Name, owner or email" style={{ marginBottom: 10 }} />
      <Button title="+ Add a new client" variant="outline" onPress={onAdd} full style={{ marginBottom: 10 }} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6, paddingBottom: 20 }}>
        {!clients ? <Skeleton rows={3} height={60} /> : null}
        {clients && list.length === 0 ? <Mu style={{ padding: 8 }}>{q ? "No client matches." : "You have no clients yet."}</Mu> : null}
        {list.map((c) => {
          const on = c.id === selected;
          return (
            <Pressable
              key={c.id}
              onPress={() => onPick(c.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, borderRadius: 16, backgroundColor: on ? alpha(p.gold, 0.16) : p.surface }}
            >
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: p.surface2, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontFamily: F.body700, fontSize: 12, color: p.sky }}>{initialsOf(c.name)}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: F.body700, fontSize: 14, color: p.text }} numberOfLines={1}>
                  {c.name}
                </Text>
                <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }} numberOfLines={1}>
                  {[c.authorisedPerson, c.email].filter(Boolean).join(" · ")}
                </Text>
              </View>
              {on ? <Icon name="check" size={18} color={p.gold} strokeWidth={2.4} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </Sheet>
  );
}
