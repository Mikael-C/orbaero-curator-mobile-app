/**
 * The app's building blocks in the OrbAero design system (build pack › Component library): cards, rows,
 * buttons and chips, fields, pickers, bottom sheets, states, toasts and confirmations. Every piece reads its
 * colours from the theme, so dark and light follow one setting. Every action is a button or a chip, never a
 * text link, and every tap target is at least 44 px.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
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
  type ScrollViewInstance,
  type StyleProp,
  type TextStyle,
  type ViewStyle
} from "react-native";
import { KeyboardSafeView, announceInputFocus, useKeepFocusedInputVisible } from "./keyboard";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useTheme, activePalette } from "@/theme/ThemeProvider";
import { alpha, TAB_BAR_SPACE, type Palette } from "@/theme/tokens";
import { F, type as TY } from "@/theme/typography";
import { refText, type Ref } from "@/lib/format";
import { TONE, type Tone } from "./theme";
import { Icon, type IconName } from "./icons";
import { GlowPulse, Rise } from "./motion";

/* ───────────── styles per theme ───────────── */

const sheetCache = new Map<string, ReturnType<typeof makeStyles>>();
function makeStyles(p: Palette) {
  return StyleSheet.create({
    h1: { ...TY.title, color: p.text, marginBottom: 6 },
    h2: { ...TY.section, color: p.text, marginBottom: 8 },
    sub: { ...TY.body, color: p.textMuted, marginBottom: 12 },
    t: { ...TY.body, color: p.text },
    mu: { ...TY.small, color: p.textMuted },
    mono: { fontFamily: F.mono500, color: p.text },
    eyebrow: { ...TY.label, color: p.textMuted },
    card: { backgroundColor: p.surface, borderRadius: 20, borderWidth: 1, borderColor: p.border, padding: 16, marginBottom: 14 },
    cardHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
    row: { flexDirection: "row", justifyContent: "space-between", gap: 10, paddingVertical: 12, borderTopWidth: 1, borderTopColor: p.divider },
    pill: { alignSelf: "flex-start", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 },
    pillText: { fontFamily: F.body700, fontSize: 11, lineHeight: 14 },
    tag: { alignSelf: "flex-start", backgroundColor: p.surface2, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, marginBottom: 4 },
    tagText: { fontFamily: F.mono500, fontSize: 11, color: p.textMuted },
    btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 16, minHeight: 48, paddingHorizontal: 16 },
    btnSm: { minHeight: 44, borderRadius: 12, paddingHorizontal: 14 },
    btnText: { fontFamily: F.body700, fontSize: 14, textAlign: "center" },
    label: { ...TY.label, color: p.textMuted, marginBottom: 6 },
    input: {
      backgroundColor: p.surface2,
      borderWidth: 1,
      borderColor: "transparent",
      borderRadius: 16,
      paddingHorizontal: 14,
      paddingVertical: Platform.OS === "ios" ? 14 : 10,
      minHeight: 48,
      fontFamily: F.body500,
      fontSize: 15,
      color: p.text
    },
    inputErr: { borderColor: p.red, backgroundColor: alpha(p.red, 0.08) },
    selectBox: { flexDirection: "row", alignItems: "center", minHeight: 48 },
    option: { minHeight: 52, justifyContent: "center", paddingHorizontal: 12, borderRadius: 14, marginBottom: 6, backgroundColor: p.surface },
    check: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: p.locked, alignItems: "center", justifyContent: "center", backgroundColor: p.surface2 },
    dayCell: { width: `${100 / 7}%`, height: 44, alignItems: "center", justifyContent: "center" },
    timeCell: { borderRadius: 12, minHeight: 44, width: 54, alignItems: "center", justifyContent: "center", backgroundColor: p.surface2 },
    backdrop: { flex: 1, backgroundColor: p.backdrop },
    sheet: {
      backgroundColor: p.scheme === "dark" ? "#0F172B" : p.surface,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingHorizontal: 20,
      paddingTop: 10,
      maxHeight: "92%"
    },
    grabber: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: p.track, marginBottom: 12 },
    sheetHead: { flexDirection: "row", alignItems: "center", marginBottom: 14, gap: 12 },
    notice: { borderRadius: 16, padding: 14, marginBottom: 14 },
    toast: { backgroundColor: p.scheme === "dark" ? p.surface2 : p.text, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, marginTop: 8 },
    kpi: { flexBasis: "47%", flexGrow: 1, backgroundColor: p.surface, borderRadius: 20, borderWidth: 1, borderColor: p.border, padding: 14 },
    kpiValue: { fontFamily: F.sora700, fontSize: 24, color: p.text, marginVertical: 6 },
    footer: { borderTopWidth: 1, borderTopColor: p.divider, backgroundColor: p.background, paddingHorizontal: 20, paddingTop: 12 }
  });
}
function stylesFor(p: Palette) {
  let st = sheetCache.get(p.scheme);
  if (!st) {
    st = makeStyles(p);
    sheetCache.set(p.scheme, st);
  }
  return st;
}
export function useStyles() {
  const { p } = useTheme();
  return stylesFor(p);
}
/** The current theme's styles (for code that styles plain Text and Views). */
export const s = new Proxy({} as ReturnType<typeof makeStyles>, { get: (_t, k) => (stylesFor(activePalette()) as any)[k] });

/* ───────────── layout ───────────── */

/**
 * A scrolling screen on the theme background. `tabs` leaves room for the floating tab bar; `header` draws the
 * canvas header (back button and title) for screens without a navigator header.
 */
export function Screen({
  children,
  refreshing,
  onRefresh,
  scroll = true,
  padded = true,
  footer,
  tabs,
  topInset,
  glow,
  gap
}: {
  children: React.ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  scroll?: boolean;
  padded?: boolean;
  footer?: React.ReactNode;
  tabs?: boolean;
  topInset?: boolean;
  glow?: boolean;
  gap?: number;
}) {
  const { p } = useTheme();
  const st = stylesFor(p);
  const insets = useSafeAreaInsets();
  const bottom = tabs ? TAB_BAR_SPACE + insets.bottom + 8 : 32 + (footer ? 0 : insets.bottom);
  const pad: ViewStyle = padded ? { paddingHorizontal: 20, paddingTop: topInset ? insets.top + 14 : 16 } : topInset ? { paddingTop: insets.top } : {};
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { ensureVisible, scrollProps } = useKeepFocusedInputVisible(scrollRef);
  const [kb, setKb] = useState(0);
  const onInset = useCallback(
    (inset: number) => {
      setKb(inset);
      if (inset > 0) ensureVisible(80);
    },
    [ensureVisible]
  );
  const body = scroll ? (
    <ScrollView
      ref={scrollRef}
      {...scrollProps}
      style={{ flex: 1 }}
      contentContainerStyle={[pad, { paddingBottom: kb > 0 ? 24 : bottom }, gap !== undefined && { gap }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={p.gold} colors={[p.gold]} progressBackgroundColor={p.surface} /> : undefined}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, pad]}>{children}</View>
  );
  return (
    <KeyboardSafeView style={{ flex: 1, backgroundColor: p.background }} onInset={onInset}>
      {glow ? (
        <LinearGradient pointerEvents="none" colors={[p.glow, p.background]} start={{ x: 0.85, y: 0 }} end={{ x: 0.5, y: 0.55 }} style={StyleSheet.absoluteFill} />
      ) : null}
      {body}
      {footer ? <View style={[st.footer, { paddingBottom: kb > 0 ? 12 : 12 + insets.bottom }]}>{footer}</View> : null}
    </KeyboardSafeView>
  );
}

/** Canvas header: a 44 px round back (or close) button, an optional eyebrow and the title, and actions on the right. */
export function ScreenHeader({
  title,
  eyebrow,
  onBack,
  close,
  right,
  mono
}: {
  title?: React.ReactNode;
  eyebrow?: React.ReactNode;
  onBack?: (() => void) | null;
  close?: boolean;
  right?: React.ReactNode;
  mono?: boolean;
}) {
  const { p } = useTheme();
  const back = onBack === undefined ? () => (router.canGoBack() ? router.back() : router.replace("/")) : onBack;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 }}>
      {back ? <IconButton icon={close ? "close" : "back"} label={close ? "Close" : "Back"} onPress={back} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        {eyebrow ? (
          typeof eyebrow === "string" ? (
            <Text style={mono ? { fontFamily: F.mono500, fontSize: 12, color: p.textMuted } : [TY.label, { color: p.textMuted }]} numberOfLines={1}>
              {eyebrow}
            </Text>
          ) : (
            eyebrow
          )
        ) : null}
        {title ? (
          typeof title === "string" ? (
            <Text style={[TY.heading, { color: p.text, marginTop: eyebrow ? 2 : 0 }]} numberOfLines={2} accessibilityRole="header">
              {title}
            </Text>
          ) : (
            title
          )
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function H1({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const st = useStyles();
  return (
    <Text style={[st.h1, style]} accessibilityRole="header">
      {children}
    </Text>
  );
}
export function H2({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const st = useStyles();
  return <Text style={[st.h2, style]}>{children}</Text>;
}
export function Sub({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const st = useStyles();
  return <Text style={[st.sub, style]}>{children}</Text>;
}
export function Eyebrow({ children, style, color }: { children: React.ReactNode; style?: StyleProp<TextStyle>; color?: string }) {
  const st = useStyles();
  return <Text style={[st.eyebrow, color ? { color } : null, style]}>{children}</Text>;
}
export function Mu({ children, style, numberOfLines }: { children: React.ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  const st = useStyles();
  return (
    <Text style={[st.mu, style]} numberOfLines={numberOfLines}>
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
  const st = useStyles();
  return (
    <Text style={[st.t, bold && { fontFamily: F.body700 }, style]} numberOfLines={numberOfLines} onPress={onPress} suppressHighlighting={!onPress}>
      {children}
    </Text>
  );
}

export function Card({
  title,
  right,
  children,
  style,
  hero,
  onPress,
  accessibilityLabel
}: {
  title?: React.ReactNode;
  right?: React.ReactNode;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  hero?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const st = useStyles();
  const inner = (
    <>
      {title || right ? (
        <View style={st.cardHead}>
          {typeof title === "string" ? <H2 style={{ flex: 1, marginBottom: 0 }}>{title}</H2> : <View style={{ flex: 1 }}>{title}</View>}
          {right}
        </View>
      ) : null}
      {children}
    </>
  );
  const base = [st.card, hero && { borderRadius: 24 }, style];
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => [base, pressed && { opacity: 0.85 }]}>
      {inner}
    </Pressable>
  ) : (
    <View style={base}>{inner}</View>
  );
}

/** A line in a card: label on the left, value or actions on the right */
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
  const st = useStyles();
  const inner = (
    <View style={[st.row, first && { borderTopWidth: 0 }, { alignItems: align }, style]}>
      {label !== undefined ? <View style={{ flex: 1, minWidth: 0 }}>{typeof label === "string" ? <T>{label}</T> : label}</View> : null}
      {value !== undefined ? (
        <View style={{ maxWidth: "62%", alignItems: "flex-end" }}>{typeof value === "string" || typeof value === "number" ? <T style={{ textAlign: "right" }}>{value}</T> : value}</View>
      ) : null}
      {children}
    </View>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [{ minHeight: 44 }, pressed && { opacity: 0.6 }]}>
      {inner}
    </Pressable>
  ) : (
    inner
  );
}

/** Status in a word and a colour (never colour alone): text in the colour, background the colour at 15 %. */
export function Pill({ tone = "gr", children, style }: { tone?: Tone; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const st = useStyles();
  useTheme();
  const t = TONE[tone];
  return (
    <View style={[st.pill, { backgroundColor: t.bg }, style]}>
      <Text style={[st.pillText, { color: t.fg }]} numberOfLines={2}>
        {children}
      </Text>
    </View>
  );
}

export type StatusKind = "action" | "waiting" | "quote" | "live" | "booked" | "done" | "locked" | "danger";
/** StatusChip kinds of the pack: action (amber), waiting (gold), quote ready / live (sky), booked / done (green), locked (muted). */
export function StatusChip({ kind, children, style }: { kind: StatusKind; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { p } = useTheme();
  const c = statusColor(p, kind);
  return (
    <View style={[{ alignSelf: "flex-start", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: kind === "locked" ? p.surface2 : alpha(c, 0.15) }, style]}>
      <Text style={{ fontFamily: F.body700, fontSize: 11, lineHeight: 14, color: kind === "waiting" ? p.goldText : c }} numberOfLines={1}>
        {children}
      </Text>
    </View>
  );
}
export function statusColor(p: Palette, kind: StatusKind) {
  return { action: p.amber, waiting: p.gold, quote: p.sky, live: p.sky, booked: p.green, done: p.green, locked: p.textMuted, danger: p.red }[kind];
}

/** A document number in mono: prefix and version small, the trip code larger */
export function RefId({ value, size = 13, style, color }: { value?: Ref | string | null; size?: number; style?: StyleProp<TextStyle>; color?: string }) {
  const { p } = useTheme();
  const text = typeof value === "string" ? value : refText(value);
  if (!text) return <Text style={[{ fontFamily: F.mono500, color: p.textMuted }, style]}>—</Text>;
  return (
    <Text style={[{ fontFamily: F.mono500, fontSize: size, color: color || p.textMuted }, style]} numberOfLines={1}>
      {text}
    </Text>
  );
}

export function Tag({ children, onPress }: { children: React.ReactNode; onPress?: () => void }) {
  const st = useStyles();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={st.tag} hitSlop={8}>
      <Text style={st.tagText}>{children}</Text>
    </Pressable>
  );
}

export function Divider({ dashed }: { dashed?: boolean }) {
  const { p } = useTheme();
  return <View style={{ height: 0, borderTopWidth: 1, borderStyle: dashed ? "dashed" : "solid", borderColor: p.divider, marginVertical: 10 }} />;
}

export function Gap({ h = 12 }: { h?: number }) {
  return <View style={{ height: h }} />;
}

export function Kpi({ label, value, sub, gold }: { label: string; value: React.ReactNode; sub?: string; gold?: boolean }) {
  const st = useStyles();
  const { p } = useTheme();
  return (
    <View style={st.kpi}>
      <Mu>{label}</Mu>
      <Text style={[st.kpiValue, gold && { color: p.goldText }]}>{value}</Text>
      {sub ? <Mu>{sub}</Mu> : null}
    </View>
  );
}

/* ───────────── actions ───────────── */

/** Primary action: 56 high (52 in cards), radius 20, gold → amber at 135°, dark text. */
export function GradientButton({
  title,
  onPress,
  icon,
  disabled,
  busy,
  compact,
  glow,
  style,
  accessibilityLabel
}: {
  title: string;
  onPress?: () => void;
  icon?: IconName;
  disabled?: boolean;
  busy?: boolean;
  compact?: boolean;
  glow?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const { p } = useTheme();
  const off = disabled || busy;
  const h = compact ? 52 : 56;
  const btn = (
    <Pressable
      onPress={off ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }}
      style={({ pressed }) => [{ borderRadius: compact ? 16 : 20, opacity: off ? 0.5 : pressed ? 0.85 : 1 }, !glow && style]}
    >
      <LinearGradient
        colors={[p.gold, p.amber]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ height: h, borderRadius: compact ? 16 : 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 18 }}
      >
        {busy ? <ActivityIndicator size="small" color={p.onGold} /> : null}
        <Text style={{ fontFamily: F.body700, fontSize: compact ? 14 : 15, color: p.onGold }} numberOfLines={1}>
          {title}
        </Text>
        {icon && !busy ? <Icon name={icon} size={18} color={p.onGold} strokeWidth={2.2} /> : null}
      </LinearGradient>
    </Pressable>
  );
  return glow && !off ? (
    <GlowPulse color={p.gold} radius={20} period={2000} spread={5} style={style}>
      {btn}
    </GlowPulse>
  ) : (
    btn
  );
}

/** Small action: gold text on a 16 % gold tint (Fix, Remind, See all, Details, Change). */
export function PillButton({
  title,
  onPress,
  disabled,
  icon,
  tone = "gold",
  style,
  accessibilityLabel
}: {
  title: string;
  onPress?: () => void;
  disabled?: boolean;
  icon?: IconName;
  tone?: "gold" | "sky" | "muted" | "danger";
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const { p } = useTheme();
  const c = tone === "sky" ? p.sky : tone === "muted" ? p.text : tone === "danger" ? p.red : p.goldText;
  const bg = tone === "sky" ? alpha(p.sky, 0.14) : tone === "muted" ? p.surface2 : tone === "danger" ? alpha(p.red, 0.12) : alpha(p.gold, 0.16);
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: Boolean(disabled) }}
      hitSlop={6}
      style={({ pressed }) => [
        { minHeight: 36, minWidth: 44, paddingHorizontal: 14, borderRadius: 12, backgroundColor: bg, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
        { opacity: disabled ? 0.5 : pressed ? 0.7 : 1 },
        style
      ]}
    >
      {icon ? <Icon name={icon} size={15} color={c} strokeWidth={2} /> : null}
      <Text style={{ fontFamily: F.body700, fontSize: 12, color: c }} numberOfLines={1}>
        {title}
      </Text>
    </Pressable>
  );
}

/** 44 px round icon button with a screen-reader label. */
export function IconButton({
  icon,
  label,
  onPress,
  color,
  badge,
  square,
  tint,
  size = 44
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  color?: string;
  badge?: number;
  square?: boolean;
  tint?: string;
  size?: number;
}) {
  const { p } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} new` : label}
      hitSlop={4}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: square ? 14 : size / 2, backgroundColor: tint || p.surface, alignItems: "center", justifyContent: "center" },
        pressed && { opacity: 0.7 }
      ]}
    >
      <Icon name={icon} size={20} color={color || p.text} strokeWidth={2} />
      {badge ? (
        <View style={{ position: "absolute", top: 6, right: 6, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: p.amber, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 }}>
          <Text style={{ fontFamily: F.body700, fontSize: 10, color: p.onGold }}>{badge > 99 ? "99+" : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

type BtnVariant = "primary" | "gold" | "default" | "ghost" | "danger" | "outline";
/** General button. "gold" is the primary gradient, "primary" a solid surface button, "outline" and "danger" outlined. */
export function Button({
  title,
  onPress,
  variant = "default",
  small,
  disabled,
  busy,
  style,
  full,
  icon
}: {
  title: string;
  onPress?: () => void;
  variant?: BtnVariant;
  small?: boolean;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  full?: boolean;
  icon?: IconName;
}) {
  const { p } = useTheme();
  const st = stylesFor(p);
  if (variant === "gold" && !small) return <GradientButton title={title} onPress={onPress} disabled={disabled} busy={busy} compact style={[full && { alignSelf: "stretch" }, style]} icon={icon} />;
  const v = {
    primary: { bg: p.surface2, fg: p.text, border: "transparent" },
    gold: { bg: p.gold, fg: p.onGold, border: "transparent" },
    default: { bg: "transparent", fg: p.text, border: alpha(p.text, 0.14) },
    outline: { bg: "transparent", fg: p.text, border: alpha(p.text, 0.14) },
    ghost: { bg: "transparent", fg: p.textMuted, border: "transparent" },
    danger: { bg: "transparent", fg: p.amber, border: alpha(p.amber, 0.4) }
  }[variant];
  const off = disabled || busy;
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }}
      style={({ pressed }) => [
        st.btn,
        small && st.btnSm,
        full && { alignSelf: "stretch" },
        { backgroundColor: v.bg, borderWidth: 1, borderColor: v.border, opacity: off ? 0.5 : pressed ? 0.75 : 1 },
        style
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={v.fg} /> : icon ? <Icon name={icon} size={16} color={v.fg} strokeWidth={2} /> : null}
      <Text style={[st.btnText, small && { fontSize: 13 }, { color: v.fg }]} numberOfLines={2}>
        {title}
      </Text>
    </Pressable>
  );
}

/** Kept for older screens: drawn as a pill button, since the app uses no text links. */
export function LinkText({ children, onPress, style, disabled }: { children: React.ReactNode; onPress?: () => void; style?: StyleProp<TextStyle>; disabled?: boolean }) {
  return <PillButton title={String(Array.isArray(children) ? children.join("") : children)} onPress={onPress} disabled={disabled} style={style as StyleProp<ViewStyle>} />;
}

export function Actions({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }, style]}>{children}</View>;
}

/* ───────────── chips, segments, switches, steppers, progress ───────────── */

/** Filter chip: height 40, radius 19; selected = text-colour background with background-colour text. */
export function Chip({ label, on, onPress, count, style }: { label: string; on: boolean; onPress: () => void; count?: number; style?: StyleProp<ViewStyle> }) {
  const { p } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [
        {
          minHeight: 40,
          paddingHorizontal: 16,
          borderRadius: 20,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: on ? p.chipOnBg : p.surface,
          borderWidth: on ? 0 : 1,
          borderColor: p.divider
        },
        pressed && { opacity: 0.75 },
        style
      ]}
    >
      <Text style={{ fontFamily: F.body700, fontSize: 13, color: on ? p.chipOnText : p.textMuted }}>
        {label}
        {count ? ` · ${count}` : ""}
      </Text>
    </Pressable>
  );
}

export function ChipRow({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[{ marginHorizontal: -20, flexGrow: 0 }, style]} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
      {children}
    </ScrollView>
  );
}

/** Segmented control: surface container radius 16, padding 4; selected segment gold with dark text (or "soft"). */
export function SegmentedControl<V extends string | number>({
  options,
  value,
  onChange,
  soft,
  height = 44,
  style
}: {
  options: { value: V; label: string; dot?: boolean }[];
  value: V;
  onChange: (v: V) => void;
  soft?: boolean;
  height?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { p } = useTheme();
  return (
    <View style={[{ flexDirection: "row", gap: 4, padding: 4, borderRadius: 16, backgroundColor: p.surface }, style]} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={{
              flex: 1,
              minHeight: height,
              borderRadius: 12,
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              gap: 4,
              paddingHorizontal: options.length >= 4 ? 2 : 4,
              backgroundColor: on ? (soft ? p.surface2 : p.gold) : "transparent"
            }}
          >
            <Text
              style={{ fontFamily: F.body700, fontSize: options.length >= 4 ? 11 : 13, letterSpacing: options.length >= 4 ? -0.1 : 0, color: on ? (soft ? p.text : p.onGold) : p.textMuted, flexShrink: 1 }}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {o.label}
            </Text>
            {o.dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: p.amber }} accessibilityLabel="action needed" /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Choice buttons (older screens): drawn as chips. */
export function Segmented<V extends string | number>({
  options,
  value,
  onChange,
  wrap = true
}: {
  options: [V, string][];
  value: V;
  onChange: (v: V) => void;
  wrap?: boolean;
  small?: boolean;
}) {
  const items = options.map(([k, l]) => <Chip key={String(k)} label={l} on={value === k} onPress={() => onChange(k)} />);
  return wrap ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>{items}</View> : <ChipRow style={{ marginBottom: 14 }}>{items}</ChipRow>;
}

/** On / off switch, 52 × 30, gold when on. */
export function Switch({ value, onChange, label, disabled }: { value: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const { p } = useTheme();
  return (
    <Pressable
      onPress={() => !disabled && onChange(!value)}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      hitSlop={8}
      style={{ width: 52, height: 30, borderRadius: 15, padding: 3, backgroundColor: value ? p.gold : p.track, alignItems: value ? "flex-end" : "flex-start", opacity: disabled ? 0.5 : 1 }}
    >
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: "#F4F1EA" }} />
    </Pressable>
  );
}

/** Two 44 × 44 buttons around a Sora number; minus is surface-2, plus is gold. */
export function Stepper({ value, onChange, min = 0, max = 99, label, size = 24, plusTone = "gold" }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string; size?: number; plusTone?: "gold" | "soft" }) {
  const { p } = useTheme();
  const btn = (txt: string, on: boolean, gold: boolean, onPress: () => void, a11y: string) => (
    <Pressable
      onPress={on ? onPress : undefined}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: !on }}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: gold ? (plusTone === "gold" ? p.gold : p.scheme === "dark" ? "#2C3D6B" : "#DCD3C3") : p.surface2,
        opacity: !on ? 0.4 : pressed ? 0.75 : 1
      })}
    >
      <Text style={{ fontFamily: F.body600, fontSize: 22, color: gold && plusTone === "gold" ? p.onGold : p.text, lineHeight: 26 }}>{txt}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
      {btn("−", value > min, false, () => onChange(Math.max(min, value - 1)), `One fewer ${label}`)}
      <Text style={{ fontFamily: F.sora700, fontSize: size, color: p.text, minWidth: 28, textAlign: "center" }} accessibilityLabel={`${value} ${label}`}>
        {value}
      </Text>
      {btn("+", value < max, true, () => onChange(Math.min(max, value + 1)), `One more ${label}`)}
    </View>
  );
}

/** n bars, height 5, gap 6: done gold, current gold → amber with a soft glow, upcoming surface-2. */
export function ProgressSteps({ count, current }: { count: number; current: number }) {
  const { p } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 6 }} accessibilityLabel={`Step ${current} of ${count}`}>
      {Array.from({ length: count }, (_, i) => {
        const n = i + 1;
        if (n === current)
          return (
            <GlowPulse key={i} color={p.gold} radius={3} period={2000} spread={3} style={{ flex: 1 }}>
              <LinearGradient colors={[p.gold, p.amber]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 5, borderRadius: 3 }} />
            </GlowPulse>
          );
        return <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: n < current ? p.gold : p.surface2 }} />;
      })}
    </View>
  );
}

/** Initials in a circle (gold gradient) or a rounded tile. */
export function Avatar({ name, size = 44, tile, tone = "gold" }: { name: string; size?: number; tile?: boolean; tone?: "gold" | "sky" }) {
  const { p } = useTheme();
  const initials = initialsOf(name);
  const r = tile ? Math.round(size * 0.35) : size / 2;
  if (tone === "sky")
    return (
      <View style={{ width: size, height: size, borderRadius: r, backgroundColor: p.surface2, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontFamily: F.sora700, fontSize: size * 0.32, color: p.sky }}>{initials}</Text>
      </View>
    );
  return (
    <LinearGradient colors={[p.gold, p.amber]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: r, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontFamily: F.sora700, fontSize: size * 0.36, color: p.onGold }}>{initials}</Text>
    </LinearGradient>
  );
}
export const initialsOf = (name: string) =>
  String(name || "")
    .replace(/\(.*?\)/g, "")
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9]/.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "·";

/** Search field: 48 high, surface, magnifier on the left. */
export function SearchInput({ value, onChangeText, placeholder, autoFocus, style, gold }: { value: string; onChangeText: (v: string) => void; placeholder: string; autoFocus?: boolean; style?: StyleProp<ViewStyle>; gold?: boolean }) {
  const { p } = useTheme();
  return (
    <View
      style={[
        { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, minHeight: gold ? 52 : 48, borderRadius: 16, backgroundColor: gold ? p.surface2 : p.surface, borderWidth: gold ? 1 : 0, borderColor: alpha(p.gold, 0.5) },
        style
      ]}
    >
      <Icon name="search" size={18} color={gold ? p.gold : p.textMuted} strokeWidth={2} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={p.textMuted}
        autoFocus={autoFocus}
        autoCorrect={false}
        autoCapitalize="none"
        onFocus={announceInputFocus}
        accessibilityLabel={placeholder}
        style={{ flex: 1, minWidth: 0, fontFamily: F.body500, fontSize: gold ? 16 : 14, color: p.text, paddingVertical: 10 }}
      />
      {value ? <IconButton icon="close" label="Clear" onPress={() => onChangeText("")} size={32} tint="transparent" color={p.textMuted} /> : null}
    </View>
  );
}

/* ───────────── form ───────────── */

export function Label({ children }: { children: React.ReactNode }) {
  const st = useStyles();
  return <Text style={st.label}>{children}</Text>;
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
  const { p } = useTheme();
  const st = stylesFor(p);
  const [focus, setFocus] = useState(false);
  return (
    <View style={[{ marginBottom: 12 }, style]}>
      {label ? <Label>{label}</Label> : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={p.textMuted}
        multiline={multiline}
        numberOfLines={multiline ? rows : 1}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize}
        editable={editable}
        onFocus={() => {
          setFocus(true);
          announceInputFocus();
        }}
        onBlur={() => {
          setFocus(false);
          onBlur?.();
        }}
        onSubmitEditing={onSubmitEditing}
        autoFocus={autoFocus}
        maxLength={maxLength}
        accessibilityLabel={label || placeholder}
        style={[
          st.input,
          multiline && { minHeight: 22 * rows + 24, textAlignVertical: "top" },
          focus && { borderColor: alpha(p.gold, 0.5) },
          error && st.inputErr,
          !editable && { opacity: 0.6 }
        ]}
      />
      {hint ? <Mu style={{ marginTop: 6 }}>{hint}</Mu> : null}
    </View>
  );
}

export interface Option {
  label: string;
  value: string;
  sub?: string;
}

/** A dropdown: tapping opens a sheet to choose from (with search when the list is long) */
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
  const { p } = useTheme();
  const st = stylesFor(p);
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
      <Pressable onPress={() => setOpen(true)} style={[st.input, st.selectBox]} accessibilityRole="button" accessibilityLabel={`${label || placeholder}: ${current ? current.label : "not chosen"}`}>
        <Text style={[st.t, !current && { color: p.textMuted }, { flex: 1 }]} numberOfLines={1}>
          {current ? current.label : placeholder}
        </Text>
        <Icon name="chevron" size={16} color={p.textMuted} />
      </Pressable>
      <Sheet visible={open} title={label || placeholder} onClose={() => setOpen(false)} scroll={false}>
        {searchable || options.length > 12 ? <SearchInput value={q} onChangeText={setQ} placeholder="Search" style={{ marginBottom: 10 }} /> : null}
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
              accessibilityRole="button"
              accessibilityState={{ selected: item.value === value }}
              style={({ pressed }) => [st.option, item.value === value && { backgroundColor: alpha(p.gold, 0.16) }, pressed && { opacity: 0.6 }]}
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
  const { p } = useTheme();
  const st = stylesFor(p);
  return (
    <Pressable
      onPress={() => !disabled && onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      style={[{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, opacity: disabled ? 0.5 : 1 }, style]}
    >
      <View style={[st.check, checked && { backgroundColor: p.gold, borderColor: p.gold }]}>{checked ? <Icon name="check" size={16} color={p.onGold} strokeWidth={2.6} /> : null}</View>
      {label !== undefined ? typeof label === "string" ? <T style={{ flexShrink: 1 }}>{label}</T> : label : null}
    </Pressable>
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
  clearable,
  renderTrigger
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  min?: string;
  error?: boolean;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
  clearable?: boolean;
  renderTrigger?: (open: () => void, shown: string) => React.ReactNode;
}) {
  const { p } = useTheme();
  const st = stylesFor(p);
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
    <View style={[renderTrigger ? null : { marginBottom: 12 }, style]}>
      {renderTrigger ? (
        renderTrigger(() => setOpen(true), shown)
      ) : (
        <>
          {label ? <Label>{label}</Label> : null}
          <Pressable onPress={() => setOpen(true)} style={[st.input, st.selectBox, error && st.inputErr]} accessibilityRole="button" accessibilityLabel={`${label || "Date"}: ${shown || "not set"}`}>
            <Text style={[st.t, !value && { color: p.textMuted }, { flex: 1 }]}>{shown || placeholder}</Text>
          </Pressable>
        </>
      )}
      <Sheet visible={open} title={label || "Date"} onClose={() => setOpen(false)}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <IconButton icon="back" label="Previous month" onPress={() => move(-1)} tint={p.surface2} />
          <T bold>
            {MONTHS[ym.m]} {ym.y}
          </T>
          <IconButton icon="chevron" label="Next month" onPress={() => move(1)} tint={p.surface2} />
        </View>
        <View style={{ flexDirection: "row" }}>
          {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
            <Text key={d} style={[st.mu, { flex: 1, textAlign: "center", paddingVertical: 4 }]}>
              {d}
            </Text>
          ))}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {cells.map((d, i) => {
            if (!d) return <View key={i} style={st.dayCell} />;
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
                accessibilityRole="button"
                accessibilityLabel={new Date(`${v}T12:00:00`).toDateString()}
                accessibilityState={{ selected: on, disabled: off }}
                style={[st.dayCell, on && { backgroundColor: p.gold, borderRadius: 12 }]}
              >
                <Text style={[st.t, { textAlign: "center" }, off && { color: p.locked }, on && { color: p.onGold, fontFamily: F.body700 }]}>{d}</Text>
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

export function TimeField({
  label,
  value,
  onChange,
  style,
  renderTrigger
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  style?: StyleProp<ViewStyle>;
  renderTrigger?: (open: () => void) => React.ReactNode;
}) {
  const { p } = useTheme();
  const st = stylesFor(p);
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
  const cell = (x: string, on: boolean, set: () => void) => (
    <Pressable key={x} onPress={set} accessibilityRole="button" accessibilityState={{ selected: on }} style={[st.timeCell, on && { backgroundColor: p.gold }]}>
      <Text style={[st.t, on && { color: p.onGold, fontFamily: F.body700 }]}>{x}</Text>
    </Pressable>
  );
  return (
    <View style={[renderTrigger ? null : { marginBottom: 12 }, style]}>
      {renderTrigger ? (
        renderTrigger(() => setOpen(true))
      ) : (
        <>
          {label ? <Label>{label}</Label> : null}
          <Pressable onPress={() => setOpen(true)} style={[st.input, st.selectBox]} accessibilityRole="button" accessibilityLabel={`${label || "Time"}: ${value || "not set"}`}>
            <Text style={[st.t, !value && { color: p.textMuted }, { flex: 1 }]}>{value || "--:--"}</Text>
          </Pressable>
        </>
      )}
      <Sheet visible={open} title={label || "Time"} onClose={() => setOpen(false)}>
        <Eyebrow>Hour</Eyebrow>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: 10 }}>{hours.map((x) => cell(x, h === x, () => setH(x)))}</View>
        <Eyebrow>Minutes</Eyebrow>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: 10 }}>{mins.map((x) => cell(x, m === x, () => setM(x)))}</View>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
          {value ? (
            <Button
              title="Clear"
              variant="outline"
              onPress={() => {
                onChange("");
                setOpen(false);
              }}
              style={{ flex: 1 }}
            />
          ) : null}
          <GradientButton
            title={`Set ${h}:${m}`}
            compact
            onPress={() => {
              onChange(`${h}:${m}`);
              setOpen(false);
            }}
            style={{ flex: 2 }}
          />
        </View>
      </Sheet>
    </View>
  );
}

/* ───────────── bottom sheets ───────────── */

/** Slides up over a dimmed backdrop (0.3 s). `full` opens from 40 px below the top (airport search, previews). */
export function Sheet({
  visible,
  title,
  onClose,
  children,
  footer,
  scroll = true,
  full,
  hideHeader
}: {
  visible: boolean;
  title?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  scroll?: boolean;
  full?: boolean;
  hideHeader?: boolean;
}) {
  const { p } = useTheme();
  const st = stylesFor(p);
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { ensureVisible, scrollProps } = useKeepFocusedInputVisible(scrollRef);
  const [kb, setKb] = useState(0);
  const onInset = useCallback(
    (inset: number) => {
      setKb(inset);
      if (inset > 0) ensureVisible(80);
    },
    [ensureVisible]
  );
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardSafeView style={{ flex: 1 }} onInset={onInset}>
        <Pressable style={[st.backdrop, full && { flex: 0, height: insets.top + 40 }]} onPress={onClose} accessibilityLabel="Close" />
        <View style={[st.sheet, { paddingBottom: kb > 0 ? 12 : 14 + insets.bottom, flexShrink: 1 }, full && { flex: 1, maxHeight: undefined }]}>
          <View style={st.grabber} />
          {!hideHeader ? (
            <View style={st.sheetHead}>
              <View style={{ flex: 1 }}>{typeof title === "string" ? <Text style={[TY.heading, { fontSize: 17, color: p.text }]} numberOfLines={2}>{title}</Text> : title}</View>
              <IconButton icon="close" label="Close" onPress={onClose} size={40} tint={p.surface2} />
            </View>
          ) : null}
          {scroll ? (
            <ScrollView ref={scrollRef} {...scrollProps} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          ) : (
            <View style={full ? { flex: 1 } : null}>{children}</View>
          )}
          {footer ? <View style={{ paddingTop: 10 }}>{footer}</View> : null}
        </View>
      </KeyboardSafeView>
    </Modal>
  );
}

/* ───────────── states ───────────── */

/** Skeleton cards in the screen's layout while it loads (no spinners). */
export function Skeleton({ rows = 3, height = 96, style }: { rows?: number; height?: number; style?: StyleProp<ViewStyle> }) {
  const { p } = useTheme();
  return (
    <View style={[{ gap: 12 }, style]} accessibilityLabel="Loading" accessibilityRole="progressbar">
      {Array.from({ length: rows }, (_, i) => (
        <Rise key={i} index={i}>
          <View style={{ height, borderRadius: 20, backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, padding: 16, gap: 10 }}>
            <View style={{ width: "40%", height: 10, borderRadius: 5, backgroundColor: p.surface2 }} />
            <View style={{ width: "70%", height: 18, borderRadius: 6, backgroundColor: p.surface2 }} />
            {height > 80 ? <View style={{ width: "55%", height: 10, borderRadius: 5, backgroundColor: p.surface2 }} /> : null}
          </View>
        </Rise>
      ))}
    </View>
  );
}

/** One line and the main action. */
export function EmptyState({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  const { p } = useTheme();
  return (
    <View style={{ paddingVertical: 36, paddingHorizontal: 20, alignItems: "center", gap: 14 }}>
      <Text style={{ fontFamily: F.body500, fontSize: 14, color: p.textMuted, textAlign: "center" }}>{text}</Text>
      {action && onAction ? <GradientButton title={action} onPress={onAction} compact style={{ minWidth: 200 }} /> : null}
    </View>
  );
}

/** Error or offline: a banner with Retry; whatever is already loaded stays visible. */
export function ErrorBanner({ text, onRetry, style }: { text: string; onRetry?: () => void; style?: StyleProp<ViewStyle> }) {
  const { p } = useTheme();
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 16, backgroundColor: alpha(p.amber, 0.14), marginBottom: 14 }, style]} accessibilityRole="alert">
      <Icon name="alert" size={18} color={p.amber} strokeWidth={2} />
      <Text style={{ flex: 1, fontFamily: F.body600, fontSize: 13, color: p.text }}>{text}</Text>
      {onRetry ? <PillButton title="Retry" onPress={onRetry} /> : null}
    </View>
  );
}

/** Loading → skeleton; error with nothing loaded → banner with Retry. */
export function LoadState({ loading, error, onRetry, rows }: { loading: boolean; error: string | null; onRetry?: () => void; rows?: number }) {
  if (error) return <ErrorBanner text={error} onRetry={onRetry} />;
  if (loading) return <Skeleton rows={rows ?? 3} />;
  return null;
}

export function Notice({ tone = "inf", children, style }: { tone?: Tone; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const st = useStyles();
  useTheme();
  const t = TONE[tone];
  return <View style={[st.notice, { backgroundColor: t.bg }, style]}>{typeof children === "string" ? <Text style={st.t}>{children}</Text> : children}</View>;
}

export function Spinner() {
  const { p } = useTheme();
  return <ActivityIndicator color={p.gold} />;
}

/* ───────────── toasts and confirmations ───────────── */

type ToastItem = { id: number; text: string; tone: "ok" | "error" };
let pushToast: ((t: ToastItem) => void) | null = null;
let seq = 0;

/** A short message at the bottom of the screen */
export function toast(text: string, tone: "ok" | "error" = "ok") {
  if (pushToast) pushToast({ id: ++seq, text, tone });
  else if (tone === "error") Alert.alert("", text);
}

export function ToastHost() {
  const { p } = useTheme();
  const st = stylesFor(p);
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
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: "flex-end", paddingBottom: TAB_BAR_SPACE + insets.bottom, paddingHorizontal: 20 }]}>
      {items.map((t) => (
        <Pressable
          key={t.id}
          onPress={() => setItems((list) => list.filter((x) => x.id !== t.id))}
          accessibilityRole="alert"
          style={[st.toast, t.tone === "error" && { backgroundColor: p.scheme === "dark" ? "#3A1F1C" : p.red }]}
        >
          <Text style={{ color: p.scheme === "dark" ? p.text : p.background, fontFamily: F.body600, fontSize: 14 }}>{t.text}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Confirmation; resolves true when the person taps the OK button */
export function confirm(message: string, opts: { title?: string; ok?: string; danger?: boolean } = {}): Promise<boolean> {
  return new Promise((resolve) => {
    if (Platform.OS === "web") {
      resolve(Boolean((globalThis as any).confirm?.(message)));
      return;
    }
    Alert.alert(
      opts.title || "Please confirm",
      message,
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        { text: opts.ok || "Confirm", style: opts.danger ? "destructive" : "default", onPress: () => resolve(true) }
      ],
      { cancelable: true, onDismiss: () => resolve(false), userInterfaceStyle: activePalette().scheme }
    );
  });
}
