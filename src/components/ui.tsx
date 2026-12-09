/**
 * The app's building blocks, matching the web Curator portal: cards, rows, pills, buttons, fields, pickers,
 * sheets (the web portal's modals), toasts and confirmations.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type TextStyle,
  type ViewStyle
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C, FS, R, TONE, type Tone } from "./theme";
import { refText, type Ref } from "@/lib/format";

/* ───────────── layout ───────────── */

export function Screen({
  children,
  refreshing,
  onRefresh,
  scroll = true,
  padded = true,
  footer
}: {
  children: React.ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  scroll?: boolean;
  padded?: boolean;
  footer?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const body = scroll ? (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={[padded && { padding: 16 }, { paddingBottom: 32 + (footer ? 0 : insets.bottom) }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={C.gold} colors={[C.gold]} /> : undefined}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, padded && { padding: 16 }]}>{children}</View>
  );
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.cream }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}>
      {body}
      {footer ? <View style={[s.footer, { paddingBottom: 10 + insets.bottom }]}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

export function H1({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.h1, style]}>{children}</Text>;
}
export function H2({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.h2, style]}>{children}</Text>;
}
export function Sub({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.sub, style]}>{children}</Text>;
}
export function Mu({ children, style, numberOfLines }: { children: React.ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  return (
    <Text style={[s.mu, style]} numberOfLines={numberOfLines}>
      {children}
    </Text>
  );
}
export function T({
  children,
  style,
  bold,
  numberOfLines,
  onPress
}: {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
  bold?: boolean;
  numberOfLines?: number;
  onPress?: () => void;
}) {
  return (
    <Text style={[s.t, bold && { fontWeight: "600" }, style]} numberOfLines={numberOfLines} onPress={onPress} suppressHighlighting={!onPress}>
      {children}
    </Text>
  );
}

export function Card({ title, right, children, style }: { title?: React.ReactNode; right?: React.ReactNode; children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.card, style]}>
      {title || right ? (
        <View style={s.cardHead}>
          {typeof title === "string" ? <H2 style={{ flex: 1, marginBottom: 0 }}>{title}</H2> : <View style={{ flex: 1 }}>{title}</View>}
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** A line in a card: label on the left, value or actions on the right (the web portal's .row) */
export function Row({
  label,
  value,
  children,
  onPress,
  first,
  align = "center",
  style
}: {
  label?: React.ReactNode;
  value?: React.ReactNode;
  children?: React.ReactNode;
  onPress?: () => void;
  first?: boolean;
  align?: "center" | "flex-start";
  style?: StyleProp<ViewStyle>;
}) {
  const inner = (
    <View style={[s.row, first && { borderTopWidth: 0 }, { alignItems: align }, style]}>
      {label !== undefined ? <View style={{ flex: 1, minWidth: 0 }}>{typeof label === "string" ? <T>{label}</T> : label}</View> : null}
      {value !== undefined ? <View style={{ maxWidth: "60%", alignItems: "flex-end" }}>{typeof value === "string" || typeof value === "number" ? <T style={{ textAlign: "right" }}>{value}</T> : value}</View> : null}
      {children}
    </View>
  );
  return onPress ? (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.6 }}>
      {inner}
    </Pressable>
  ) : (
    inner
  );
}

export function Pill({ tone = "gr", children, style }: { tone?: Tone; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = TONE[tone];
  return (
    <View style={[s.pill, { backgroundColor: t.bg }, style]}>
      <Text style={[s.pillText, { color: t.fg }]} numberOfLines={2}>
        {children}
      </Text>
    </View>
  );
}

/** A document number: prefix and version small, the trip code large (the web portal's Oid) */
export function RefId({ value, size = FS.md, style }: { value?: Ref | string | null; size?: number; style?: StyleProp<TextStyle> }) {
  const text = typeof value === "string" ? value : refText(value);
  if (!text) return <Text style={[s.t, style]}>—</Text>;
  const m = text.match(/^([A-Z]+-)?([A-Z]{2}\d{3,6})(.*)$/i);
  if (!m) return <Text style={[s.mono, { fontSize: size }, style]}>{text}</Text>;
  const small = Math.max(10, Math.round(size * 0.7));
  return (
    <Text style={[s.mono, { fontSize: size }, style]}>
      {m[1] ? <Text style={{ fontSize: small, color: C.mute }}>{m[1]}</Text> : null}
      <Text style={{ fontWeight: "600" }}>{m[2]}</Text>
      {m[3] ? <Text style={{ fontSize: small, color: C.mute }}>{m[3]}</Text> : null}
    </Text>
  );
}

export function Tag({ children, onPress }: { children: React.ReactNode; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={s.tag}>
      <Text style={s.tagText}>{children}</Text>
    </Pressable>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: C.line, marginVertical: 10 }} />;
}

export function Gap({ h = 12 }: { h?: number }) {
  return <View style={{ height: h }} />;
}

export function Kpi({ label, value, sub, gold }: { label: string; value: React.ReactNode; sub?: string; gold?: boolean }) {
  return (
    <View style={s.kpi}>
      <Mu>{label}</Mu>
      <Text style={[s.kpiValue, gold && { color: C.gold }]}>{value}</Text>
      {sub ? <Mu>{sub}</Mu> : null}
    </View>
  );
}

/* ───────────── actions ───────────── */

type BtnVariant = "primary" | "gold" | "default" | "ghost" | "danger";
export function Button({
  title,
  onPress,
  variant = "default",
  small,
  disabled,
  busy,
  style,
  full
}: {
  title: string;
  onPress?: () => void;
  variant?: BtnVariant;
  small?: boolean;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  full?: boolean;
}) {
  const v = {
    primary: { bg: C.nav, fg: C.white, border: C.nav },
    gold: { bg: C.gold, fg: C.white, border: C.gold },
    default: { bg: C.white, fg: C.ink, border: C.line },
    ghost: { bg: "transparent", fg: C.sub, border: "transparent" },
    danger: { bg: C.white, fg: C.red, border: "#e0a59f" }
  }[variant];
  const off = disabled || busy;
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(off) }}
      style={({ pressed }) => [
        s.btn,
        small && s.btnSm,
        full && { alignSelf: "stretch" },
        { backgroundColor: v.bg, borderColor: v.border, opacity: off ? 0.5 : pressed ? 0.75 : 1 },
        style
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={v.fg} style={{ marginRight: 8 }} /> : null}
      <Text style={[s.btnText, small && { fontSize: 13 }, { color: v.fg }]} numberOfLines={2}>
        {title}
      </Text>
    </Pressable>
  );
}

export function LinkText({ children, onPress, style, disabled }: { children: React.ReactNode; onPress?: () => void; style?: StyleProp<TextStyle>; disabled?: boolean }) {
  return (
    <Text onPress={disabled ? undefined : onPress} style={[s.link, disabled && { opacity: 0.5 }, style]} suppressHighlighting>
      {children}
    </Text>
  );
}

export function Actions({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }, style]}>{children}</View>;
}

/* ───────────── form ───────────── */

export function Label({ children }: { children: React.ReactNode }) {
  return <Text style={s.label}>{children}</Text>;
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline,
  rows = 3,
  keyboardType,
  secureTextEntry,
  autoCapitalize,
  error,
  style,
  editable = true,
  onBlur,
  onSubmitEditing,
  hint,
  autoFocus,
  maxLength
}: {
  label?: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  keyboardType?: KeyboardTypeOptions;
  secureTextEntry?: boolean;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  error?: boolean;
  style?: StyleProp<ViewStyle>;
  editable?: boolean;
  onBlur?: () => void;
  onSubmitEditing?: () => void;
  hint?: string;
  autoFocus?: boolean;
  maxLength?: number;
}) {
  return (
    <View style={[{ marginBottom: 12 }, style]}>
      {label ? <Label>{label}</Label> : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={C.mute}
        multiline={multiline}
        numberOfLines={multiline ? rows : 1}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize}
        editable={editable}
        onBlur={onBlur}
        onSubmitEditing={onSubmitEditing}
        autoFocus={autoFocus}
        maxLength={maxLength}
        style={[s.input, multiline && { minHeight: 22 * rows + 20, textAlignVertical: "top" }, error && s.inputErr, !editable && { backgroundColor: C.bg, color: C.mute }]}
      />
      {hint ? <Mu style={{ marginTop: 4 }}>{hint}</Mu> : null}
    </View>
  );
}

export interface Option {
  label: string;
  value: string;
  sub?: string;
}

/** A dropdown: tapping opens a list to choose from (with search when the list is long) */
export function Select({
  label,
  value,
  options,
  onChange,
  placeholder = "Choose…",
  style,
  searchable
}: {
  label?: string;
  value: string;
  options: Option[];
  onChange: (v: string) => void;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
  searchable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const current = options.find((o) => o.value === value);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? options.filter((o) => `${o.label} ${o.sub || ""}`.toLowerCase().includes(t)) : options;
  }, [options, q]);
  return (
    <View style={[{ marginBottom: 12 }, style]}>
      {label ? <Label>{label}</Label> : null}
      <Pressable onPress={() => setOpen(true)} style={[s.input, s.selectBox]}>
        <Text style={[s.t, !current && { color: C.mute }, { flex: 1 }]} numberOfLines={1}>
          {current ? current.label : placeholder}
        </Text>
        <Text style={{ color: C.mute }}>▾</Text>
      </Pressable>
      <Sheet visible={open} title={label || placeholder} onClose={() => setOpen(false)} scroll={false}>
        {searchable || options.length > 12 ? <Field value={q} onChangeText={setQ} placeholder="Search" autoCapitalize="none" /> : null}
        <FlatList
          data={list}
          keyExtractor={(o) => o.value}
          keyboardShouldPersistTaps="handled"
          style={{ maxHeight: 460 }}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => {
                onChange(item.value);
                setOpen(false);
                setQ("");
              }}
              style={({ pressed }) => [s.option, item.value === value && { backgroundColor: C.goldTint }, pressed && { opacity: 0.6 }]}
            >
              <T bold={item.value === value}>{item.label}</T>
              {item.sub ? <Mu>{item.sub}</Mu> : null}
            </Pressable>
          )}
          ListEmptyComponent={<Mu style={{ padding: 12 }}>Nothing matches.</Mu>}
        />
      </Sheet>
    </View>
  );
}

export function Checkbox({ checked, onChange, label, disabled, style }: { checked: boolean; onChange: (v: boolean) => void; label?: React.ReactNode; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      onPress={() => !disabled && onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      style={[{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6, opacity: disabled ? 0.5 : 1 }, style]}
    >
      <View style={[s.check, checked && { backgroundColor: C.nav, borderColor: C.nav }]}>{checked ? <Text style={{ color: C.white, fontSize: 13, fontWeight: "700" }}>✓</Text> : null}</View>
      {label !== undefined ? typeof label === "string" ? <T style={{ flexShrink: 1 }}>{label}</T> : label : null}
    </Pressable>
  );
}

/** Choice buttons (the web portal's .seg and pill choices) */
export function Segmented<V extends string | number>({
  options,
  value,
  onChange,
  wrap = true,
  small
}: {
  options: [V, string][];
  value: V;
  onChange: (v: V) => void;
  wrap?: boolean;
  small?: boolean;
}) {
  const buttons = options.map(([k, l]) => (
    <Pressable key={String(k)} onPress={() => onChange(k)} style={[s.segBtn, small && { paddingVertical: 6, paddingHorizontal: 10 }, value === k && s.segOn]}>
      <Text style={[s.segText, small && { fontSize: 13 }, value === k && { color: C.white }]}>{l}</Text>
    </Pressable>
  ));
  return wrap ? (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>{buttons}</View>
  ) : (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>
      {buttons}
    </ScrollView>
  );
}

/* ───────────── dates and times (no native picker needed) ───────────── */

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function DateField({
  label,
  value,
  onChange,
  min,
  error,
  placeholder = "Pick a date",
  style,
  clearable
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  min?: string;
  error?: boolean;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
  clearable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const start = value || min || iso(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
  const [ym, setYm] = useState(() => ({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)) - 1 }));
  useEffect(() => {
    if (open) {
      const v = value || min || start;
      setYm({ y: Number(v.slice(0, 4)), m: Number(v.slice(5, 7)) - 1 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const first = new Date(ym.y, ym.m, 1);
  const offset = (first.getDay() + 6) % 7; // weeks start on Monday
  const days = new Date(ym.y, ym.m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const shown = value ? new Date(`${value}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "";
  const move = (delta: number) => setYm(({ y, m }) => ({ y: m + delta < 0 ? y - 1 : m + delta > 11 ? y + 1 : y, m: (m + delta + 12) % 12 }));
  return (
    <View style={[{ marginBottom: 12 }, style]}>
      {label ? <Label>{label}</Label> : null}
      <Pressable onPress={() => setOpen(true)} style={[s.input, s.selectBox, error && s.inputErr]}>
        <Text style={[s.t, !value && { color: C.mute }, { flex: 1 }]}>{shown || placeholder}</Text>
        <Text style={{ color: C.mute }}>📅</Text>
      </Pressable>
      <Sheet visible={open} title={label || "Date"} onClose={() => setOpen(false)}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <Button title="‹" small onPress={() => move(-1)} />
          <T bold>
            {MONTHS[ym.m]} {ym.y}
          </T>
          <Button title="›" small onPress={() => move(1)} />
        </View>
        <View style={{ flexDirection: "row" }}>
          {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
            <Text key={d} style={[s.mu, { flex: 1, textAlign: "center", paddingVertical: 4 }]}>
              {d}
            </Text>
          ))}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {cells.map((d, i) => {
            if (!d) return <View key={i} style={s.dayCell} />;
            const v = iso(ym.y, ym.m, d);
            const off = Boolean(min && v < min);
            const on = v === value;
            return (
              <Pressable
                key={i}
                disabled={off}
                onPress={() => {
                  onChange(v);
                  setOpen(false);
                }}
                style={[s.dayCell, on && { backgroundColor: C.nav, borderRadius: 8 }]}
              >
                <Text style={[s.t, { textAlign: "center" }, off && { color: "#c4c9cf" }, on && { color: C.white, fontWeight: "700" }]}>{d}</Text>
              </Pressable>
            );
          })}
        </View>
        {clearable && value ? (
          <Button
            title="Clear the date"
            variant="ghost"
            onPress={() => {
              onChange("");
              setOpen(false);
            }}
          />
        ) : null}
      </Sheet>
    </View>
  );
}

export function TimeField({ label, value, onChange, style }: { label?: string; value: string; onChange: (v: string) => void; style?: StyleProp<ViewStyle> }) {
  const [open, setOpen] = useState(false);
  const [h, setH] = useState(value ? value.slice(0, 2) : "12");
  const [m, setM] = useState(value ? value.slice(3, 5) : "00");
  useEffect(() => {
    if (open) {
      setH(value ? value.slice(0, 2) : "12");
      setM(value ? value.slice(3, 5) : "00");
    }
  }, [open, value]);
  const hours = Array.from({ length: 24 }, (_, i) => pad(i));
  const mins = Array.from({ length: 12 }, (_, i) => pad(i * 5));
  return (
    <View style={[{ marginBottom: 12 }, style]}>
      {label ? <Label>{label}</Label> : null}
      <Pressable onPress={() => setOpen(true)} style={[s.input, s.selectBox]}>
        <Text style={[s.t, !value && { color: C.mute }, { flex: 1 }]}>{value || "--:--"}</Text>
        <Text style={{ color: C.mute }}>🕑</Text>
      </Pressable>
      <Sheet visible={open} title={label || "Time"} onClose={() => setOpen(false)}>
        <Mu>Hour</Mu>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: 8 }}>
          {hours.map((x) => (
            <Pressable key={x} onPress={() => setH(x)} style={[s.timeCell, h === x && s.segOn]}>
              <Text style={[s.t, h === x && { color: C.white }]}>{x}</Text>
            </Pressable>
          ))}
        </View>
        <Mu>Minutes</Mu>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: 8 }}>
          {mins.map((x) => (
            <Pressable key={x} onPress={() => setM(x)} style={[s.timeCell, m === x && s.segOn]}>
              <Text style={[s.t, m === x && { color: C.white }]}>{x}</Text>
            </Pressable>
          ))}
        </View>
        <Actions style={{ justifyContent: "flex-end", marginTop: 8 }}>
          {value ? (
            <Button
              title="Clear"
              variant="ghost"
              onPress={() => {
                onChange("");
                setOpen(false);
              }}
            />
          ) : null}
          <Button
            title={`Set ${h}:${m}`}
            variant="primary"
            onPress={() => {
              onChange(`${h}:${m}`);
              setOpen(false);
            }}
          />
        </Actions>
      </Sheet>
    </View>
  );
}

/* ───────────── sheets (the web portal's modals) ───────────── */

export function Sheet({
  visible,
  title,
  onClose,
  children,
  footer,
  scroll = true
}: {
  visible: boolean;
  title?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  scroll?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={s.backdrop} onPress={onClose} />
        <View style={[s.sheet, { paddingBottom: 12 + insets.bottom }]}>
          <View style={s.sheetHead}>
            <Text style={[s.h2, { flex: 1, marginBottom: 0 }]} numberOfLines={2}>
              {title}
            </Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close">
              <Text style={{ fontSize: 22, color: C.mute }}>×</Text>
            </Pressable>
          </View>
          {scroll ? (
            <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 8 }}>
              {children}
            </ScrollView>
          ) : (
            <View>{children}</View>
          )}
          {footer ? <View style={{ paddingTop: 8 }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/* ───────────── states and messages ───────────── */

export function LoadState({ loading, error, onRetry }: { loading: boolean; error: string | null; onRetry?: () => void }) {
  if (error)
    return (
      <Card>
        <T style={{ color: C.red }}>{error}</T>
        {onRetry ? (
          <LinkText onPress={onRetry} style={{ marginTop: 8 }}>
            Try again
          </LinkText>
        ) : null}
      </Card>
    );
  if (loading)
    return (
      <View style={{ paddingVertical: 32, alignItems: "center" }}>
        <ActivityIndicator color={C.gold} />
        <Mu style={{ marginTop: 8 }}>Loading…</Mu>
      </View>
    );
  return null;
}

export function Notice({ tone = "inf", children, style }: { tone?: Tone; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = TONE[tone];
  return (
    <View style={[s.notice, { backgroundColor: t.bg }, style]}>
      {typeof children === "string" ? <Text style={[s.t, { color: t.fg }]}>{children}</Text> : children}
    </View>
  );
}

/* ───────────── toasts and confirmations ───────────── */

type ToastItem = { id: number; text: string; tone: "ok" | "error" };
let pushToast: ((t: ToastItem) => void) | null = null;
let seq = 0;

/** A short message at the bottom of the screen (the web portal's toast) */
export function toast(text: string, tone: "ok" | "error" = "ok") {
  if (pushToast) pushToast({ id: ++seq, text, tone });
  else if (tone === "error") Alert.alert("", text);
}

export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const insets = useSafeAreaInsets();
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    pushToast = (t) => {
      setItems((list) => [...list.slice(-2), t]);
      timers.current.push(setTimeout(() => setItems((list) => list.filter((x) => x.id !== t.id)), t.tone === "error" ? 5000 : 3200));
    };
    return () => {
      pushToast = null;
      timers.current.forEach(clearTimeout);
    };
  }, []);
  if (!items.length) return null;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: "flex-end", paddingBottom: 70 + insets.bottom, paddingHorizontal: 16 }]}>
      {items.map((t) => (
        <Pressable key={t.id} onPress={() => setItems((list) => list.filter((x) => x.id !== t.id))} style={[s.toast, t.tone === "error" && { backgroundColor: C.red }]}>
          <Text style={{ color: C.white, fontSize: FS.sm }}>{t.text}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** In-app confirmation; resolves true when the person taps the OK button */
export function confirm(message: string, opts: { title?: string; ok?: string; danger?: boolean } = {}): Promise<boolean> {
  return new Promise((resolve) => {
    if (Platform.OS === "web") {
      resolve(Boolean((globalThis as any).confirm?.(message)));
      return;
    }
    Alert.alert(opts.title || "Please confirm", message, [
      { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
      { text: opts.ok || "Confirm", style: opts.danger ? "destructive" : "default", onPress: () => resolve(true) }
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}

/* ───────────── styles ───────────── */

export const s = StyleSheet.create({
  h1: { fontSize: FS.xl, fontWeight: "600", color: C.ink, marginBottom: 4 },
  h2: { fontSize: FS.md, fontWeight: "600", color: C.ink, marginBottom: 8 },
  sub: { fontSize: FS.sm, color: C.sub, marginBottom: 12 },
  t: { fontSize: FS.sm + 1, color: C.ink, lineHeight: 21 },
  mu: { fontSize: FS.xs + 1, color: C.mute, lineHeight: 18 },
  mono: { fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }), color: C.ink },
  card: { backgroundColor: C.card, borderRadius: R.card, borderWidth: 1, borderColor: C.line, padding: 14, marginBottom: 12 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line },
  pill: { alignSelf: "flex-start", borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 3 },
  pillText: { fontSize: FS.xs, fontWeight: "600" },
  tag: { alignSelf: "flex-start", backgroundColor: C.greyTint, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, marginBottom: 4 },
  tagText: { fontSize: FS.xs, color: C.sub, fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }) },
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", borderWidth: 1, borderRadius: R.radius, paddingVertical: 11, paddingHorizontal: 16 },
  btnSm: { paddingVertical: 6, paddingHorizontal: 10 },
  btnText: { fontSize: FS.sm + 1, fontWeight: "600", textAlign: "center" },
  link: { color: C.blue, fontSize: FS.sm + 1, textDecorationLine: "underline" },
  label: { fontSize: FS.xs, fontWeight: "600", color: C.sub, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 6 },
  input: { backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: R.radius, paddingHorizontal: 12, paddingVertical: Platform.OS === "ios" ? 12 : 9, fontSize: FS.sm + 1, color: C.ink },
  inputErr: { borderColor: "#e0a59f", backgroundColor: "#fffafa" },
  selectBox: { flexDirection: "row", alignItems: "center", minHeight: 44 },
  option: { paddingVertical: 12, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: C.line },
  check: { width: 22, height: 22, borderRadius: 5, borderWidth: 1.5, borderColor: "#aab1b8", alignItems: "center", justifyContent: "center", backgroundColor: C.white },
  segBtn: { borderWidth: 1, borderColor: C.line, backgroundColor: C.white, borderRadius: R.radius, paddingVertical: 9, paddingHorizontal: 14 },
  segOn: { backgroundColor: C.nav, borderColor: C.nav },
  segText: { fontSize: FS.sm, color: C.ink, fontWeight: "500" },
  dayCell: { width: `${100 / 7}%`, height: 44, alignItems: "center", justifyContent: "center" },
  timeCell: { borderWidth: 1, borderColor: C.line, borderRadius: 6, paddingVertical: 8, width: 52, alignItems: "center", backgroundColor: C.white },
  backdrop: { flex: 1, backgroundColor: "rgba(15,26,38,0.35)" },
  sheet: { backgroundColor: C.cream, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: 16, paddingTop: 14, maxHeight: "90%" },
  sheetHead: { flexDirection: "row", alignItems: "center", marginBottom: 12, gap: 12 },
  notice: { borderRadius: R.radius, padding: 12, marginBottom: 12 },
  toast: { backgroundColor: C.nav, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 14, marginTop: 8 },
  kpi: { flexBasis: "47%", flexGrow: 1, backgroundColor: C.card, borderRadius: R.card, borderWidth: 1, borderColor: C.line, padding: 14 },
  kpiValue: { fontSize: 24, fontWeight: "700", color: C.ink, marginVertical: 6 },
  footer: { borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.white, paddingHorizontal: 16, paddingTop: 10 }
});
