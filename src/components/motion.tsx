/**
 * Motion (build pack › How to build › Animations), all on the UI thread with Reanimated. When the phone's
 * Reduce Motion setting is on, every piece shows its end state and nothing moves.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Text, View, type LayoutChangeEvent, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming
} from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Stop } from "react-native-svg";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/theme/ThemeProvider";
import { alpha } from "@/theme/tokens";
import { F } from "@/theme/typography";
import { PLANE_PATH } from "./icons";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const EASE_RISE = Easing.bezier(0.2, 0.8, 0.2, 1);

let gradientSeq = 0;
/** A gradient id unique to this drawing (several arcs on one screen must not share one). */
function useGradientId(prefix: string) {
  const ref = useRef("");
  if (!ref.current) ref.current = `${prefix}${++gradientSeq}`;
  return ref.current;
}

/** True when motion is allowed (Reduce Motion is off). */
export function useMotion() {
  return !useReducedMotion();
}

/* ───────────── card entrance ───────────── */

/** Rises 14 px and fades in once on open; list items pass index for a 0.1 s stagger. */
export function Rise({ children, index = 0, delay, style }: { children: React.ReactNode; index?: number; delay?: number; style?: StyleProp<ViewStyle> }) {
  const motion = useMotion();
  const v = useSharedValue(motion ? 0 : 1);
  useEffect(() => {
    if (!motion) {
      v.value = 1;
      return;
    }
    v.value = withDelay(delay ?? Math.min(index, 8) * 100, withTiming(1, { duration: 500, easing: EASE_RISE }));
  }, [motion, index, delay, v]);
  const st = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: (1 - v.value) * 14 }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/* ───────────── live dot ───────────── */

export function LiveDot({ color, size = 8 }: { color: string; size?: number }) {
  const motion = useMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!motion) return;
    v.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.ease) }), -1, false);
    return () => cancelAnimation(v);
  }, [motion, v]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.9 * (1 - v.value), transform: [{ scale: 0.6 + 1.8 * v.value }] }));
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ position: "absolute", width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
      {motion ? <Animated.View style={[{ position: "absolute", width: size, height: size, borderRadius: size / 2, backgroundColor: color }, ring]} /> : null}
    </View>
  );
}

/* ───────────── route arc ───────────── */

type Pt = { x: number; y: number };
const quad = (a: Pt, c: Pt, b: Pt, t: number): Pt => {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
};

/**
 * A curve between two airport dots, gold to sky. The stroke draws itself once on open and the plane flies along it,
 * nose forward, fading in for the first 8 % and out for the last 8 %.
 */
export function RouteArc({
  width,
  height,
  lift = 0.62,
  baseline = 0.42,
  plane = true,
  dashedTrack = true,
  drawMs = 2200,
  strokeWidth = 2.5,
  dotRadius = 5,
  startColor,
  endColor,
  planeColor
}: {
  width: number;
  height: number;
  lift?: number;
  /** Where the two airport dots sit, as a share of the height from the top. */
  baseline?: number;
  plane?: boolean;
  dashedTrack?: boolean;
  drawMs?: number;
  strokeWidth?: number;
  dotRadius?: number;
  startColor?: string;
  endColor?: string;
  planeColor?: string;
}) {
  const { p } = useTheme();
  const motion = useMotion();
  const a = { x: 24 * (width / 320), y: height * baseline };
  const b = { x: width - 20 * (width / 320), y: height * baseline };
  const c = { x: width / 2, y: height * baseline - height * lift };
  const d = `M ${a.x} ${a.y} Q ${c.x} ${c.y} ${b.x} ${b.y}`;
  const length = useMemo(() => {
    let L = 0;
    let prev = a;
    for (let i = 1; i <= 40; i++) {
      const q = quad(a, c, b, i / 40);
      L += Math.hypot(q.x - prev.x, q.y - prev.y);
      prev = q;
    }
    return Math.ceil(L) + 2;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height, lift, baseline]);

  const draw = useSharedValue(motion ? 0 : 1);
  const t = useSharedValue(0);
  useEffect(() => {
    if (!motion) {
      draw.value = 1;
      return;
    }
    draw.value = withTiming(1, { duration: drawMs, easing: Easing.out(Easing.cubic) });
    if (plane) t.value = withRepeat(withTiming(1, { duration: 5000, easing: Easing.inOut(Easing.ease) }), -1, false);
    return () => {
      cancelAnimation(draw);
      cancelAnimation(t);
    };
  }, [motion, plane, drawMs, draw, t]);

  const lineProps = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - draw.value) }));
  const planeStyle = useAnimatedStyle(() => {
    const k = t.value;
    const u = 1 - k;
    const x = u * u * a.x + 2 * u * k * c.x + k * k * b.x;
    const y = u * u * a.y + 2 * u * k * c.y + k * k * b.y;
    const dx = 2 * u * (c.x - a.x) + 2 * k * (b.x - c.x);
    const dy = 2 * u * (c.y - a.y) + 2 * k * (b.y - c.y);
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const op = k < 0.08 ? k / 0.08 : k > 0.92 ? (1 - k) / 0.08 : 1;
    return { opacity: op, transform: [{ translateX: x - 11 }, { translateY: y - 11 }, { rotate: `${angle}deg` }] };
  });

  const gid = useGradientId("arc");
  const s1 = startColor || p.gold;
  const s2 = endColor || p.sky;
  return (
    <View style={{ width, height }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Svg width={width} height={height}>
      <Defs>
        <SvgGradient id={gid} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={s1} />
          <Stop offset="1" stopColor={s2} />
        </SvgGradient>
      </Defs>
      {dashedTrack ? <Path d={d} fill="none" stroke={alpha(p.text, 0.12)} strokeWidth={2} strokeDasharray="4 6" /> : null}
      <AnimatedPath d={d} fill="none" stroke={`url(#${gid})`} strokeWidth={strokeWidth} strokeLinecap="round" strokeDasharray={`${length} ${length}`} animatedProps={lineProps} />
      <Circle cx={a.x} cy={a.y} r={dotRadius} fill={s1} />
      <Circle cx={b.x} cy={b.y} r={dotRadius} fill={s2} />
    </Svg>
      {plane && motion ? (
        <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, top: 0, width: 22, height: 22 }, planeStyle]}>
          <Svg width={22} height={22} viewBox="0 0 24 24">
            <Path d={PLANE_PATH} fill={planeColor || p.text} />
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}

/* ───────────── plane on the ticket ───────────── */

export function TicketPlane({ color }: { color: string }) {
  const motion = useMotion();
  const [w, setW] = useState(0);
  const v = useSharedValue(motion ? 0 : 0.5);
  useEffect(() => {
    if (!motion || !w) return;
    v.value = withRepeat(withTiming(1, { duration: 3600, easing: Easing.inOut(Easing.ease) }), -1, true);
    return () => cancelAnimation(v);
  }, [motion, w, v]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: v.value * Math.max(0, w - 20) }] }));
  return (
    <View style={{ flex: 1, height: 24, justifyContent: "center" }} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
      <View style={{ position: "absolute", left: 0, right: 0, top: 11, borderTopWidth: 2, borderStyle: "dashed", borderColor: alpha(color, 0.4) }} />
      <Animated.View style={[{ position: "absolute", top: 2, left: 0 }, st]}>
        <Svg width={20} height={20} viewBox="0 0 24 24">
          <Path d={PLANE_PATH} fill={color} />
        </Svg>
      </Animated.View>
    </View>
  );
}

/* ───────────── radar sweep and shimmer ("desk is sourcing") ───────────── */

export function RadarSweep({ size = 36, color, duration = 1800, border = true, strength = 0.75 }: { size?: number; color: string; duration?: number; border?: boolean; strength?: number }) {
  const motion = useMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!motion) return;
    v.value = withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(v);
  }, [motion, duration, v]);
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${v.value * 360}deg` }] }));
  const r = size / 2;
  const gid = useGradientId("sweep");
  return (
    <View
      style={{ width: size, height: size, borderRadius: r, overflow: "hidden", borderWidth: border ? 1 : 0, borderColor: alpha(color, 0.4) }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[{ position: "absolute", width: size, height: size }, st]}>
        <Svg width={size} height={size}>
          <Defs>
            <SvgGradient id={gid} x1="0" y1="0" x2="1" y2="0.6">
              <Stop offset="0" stopColor={color} stopOpacity={strength} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </SvgGradient>
          </Defs>
          <Path d={`M ${r} ${r} L ${r} 0 A ${r} ${r} 0 0 1 ${r + r * Math.sin(Math.PI / 1.6)} ${r - r * Math.cos(Math.PI / 1.6)} Z`} fill={`url(#${gid})`} />
        </Svg>
      </Animated.View>
    </View>
  );
}

export function ShimmerBar({ height = 6 }: { height?: number }) {
  const { p } = useTheme();
  const motion = useMotion();
  const [w, setW] = useState(0);
  const v = useSharedValue(0);
  useEffect(() => {
    if (!motion || !w) return;
    v.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(v);
  }, [motion, w, v]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: -w * 0.5 + v.value * w * 1.5 }] }));
  const hi = p.scheme === "dark" ? "#2C3D6B" : "#D9CBAE";
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: p.surface2, overflow: "hidden" }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {motion && w ? (
        <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, width: w * 0.5 }, st]}>
          <LinearGradient colors={[p.surface2, hi, p.surface2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/* ───────────── gold sheen (Curator card, boarding pass) ───────────── */

export function Sheen({ color = "rgba(245,203,110,0.28)", duration = 4500 }: { color?: string; duration?: number }) {
  const motion = useMotion();
  const [w, setW] = useState(0);
  const v = useSharedValue(0);
  useEffect(() => {
    if (!motion || !w) return;
    // Crosses in 60 % of the cycle, rests the other 40 %
    v.value = withRepeat(withSequence(withTiming(1, { duration: duration * 0.6, easing: Easing.inOut(Easing.ease) }), withTiming(1, { duration: duration * 0.4 }), withTiming(0, { duration: 0 })), -1, false);
    return () => cancelAnimation(v);
  }, [motion, w, duration, v]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: -w * 0.6 + v.value * w * 1.8 }, { rotate: "20deg" }] }));
  if (!motion) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, overflow: "hidden" }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w ? (
        <Animated.View style={[{ position: "absolute", top: "-40%", height: "180%", width: w * 0.4 }, st]}>
          <LinearGradient colors={["transparent", color, "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/* ───────────── countdown with a flipping seconds box ───────────── */

function FlipBox({ value, flip, style, textStyle }: { value: string; flip: boolean; style: StyleProp<ViewStyle>; textStyle: StyleProp<TextStyle> }) {
  const v = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!flip) return;
    v.value = 0;
    v.value = withTiming(1, { duration: 450, easing: Easing.out(Easing.ease) });
  }, [value, flip, v]);
  const st = useAnimatedStyle(() => ({ transform: [{ perspective: 300 }, { rotateX: `${(1 - v.value) * 90}deg` }] }));
  return (
    <Animated.View style={[style, st]}>
      <Text style={textStyle}>{value}</Text>
    </Animated.View>
  );
}

/** hh:mm:ss to a moment, computed in UTC; seconds flip on change. */
export function Countdown({ to, size = 15 }: { to: number; size?: number }) {
  const { p } = useTheme();
  const motion = useMotion();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.floor((to - now) / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  const hh = pad(Math.floor(left / 3600));
  const mm = pad(Math.floor((left % 3600) / 60));
  const ss = pad(left % 60);
  const box: ViewStyle = { backgroundColor: p.digitBox, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 4 };
  const txt: TextStyle = { fontFamily: F.mono700, fontSize: size, color: p.scheme === "dark" ? p.goldText : "#F5CB6E" };
  const sep: TextStyle = { fontFamily: F.mono700, fontSize: size, color: p.textMuted, paddingTop: 4 };
  return (
    <View style={{ flexDirection: "row", gap: 3 }} accessibilityLabel={`Wheels up in ${Number(hh)} hours ${Number(mm)} minutes`}>
      <FlipBox value={hh} flip={false} style={box} textStyle={txt} />
      <Text style={sep}>:</Text>
      <FlipBox value={mm} flip={false} style={box} textStyle={txt} />
      <Text style={sep}>:</Text>
      <FlipBox value={ss} flip={motion} style={box} textStyle={txt} />
    </View>
  );
}

/* ───────────── token balance counting up ───────────── */

export function CountUp({ value, duration = 1400, style }: { value: number; duration?: number; style?: StyleProp<TextStyle> }) {
  const motion = useMotion();
  const [shown, setShown] = useState(motion ? 0 : value);
  useEffect(() => {
    if (!motion) {
      setShown(value);
      return;
    }
    let raf = 0;
    const start = Date.now();
    const from = 0;
    const tick = () => {
      const k = Math.min(1, (Date.now() - start) / duration);
      setShown(Math.round(from + (value - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, motion]);
  return <Text style={style}>{shown}</Text>;
}

/* ───────────── glows and rings ───────────── */

/** A soft glow pulsing outward behind its child (Show my code, Send request, current progress step). */
export function GlowPulse({ color, radius, period = 2600, spread = 14, children, style }: { color: string; radius: number; period?: number; spread?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const motion = useMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!motion) return;
    v.value = withRepeat(withTiming(1, { duration: period, easing: Easing.out(Easing.ease) }), -1, false);
    return () => cancelAnimation(v);
  }, [motion, period, v]);
  // A ring that grows outward by `spread` and fades (like box-shadow 0 0 0 n)
  const st = useAnimatedStyle(() => {
    const g = spread * v.value;
    return { opacity: 0.35 * (1 - v.value), top: -g, left: -g, right: -g, bottom: -g, borderRadius: radius + g };
  });
  return (
    <View style={style}>
      {motion ? <Animated.View pointerEvents="none" style={[{ position: "absolute", backgroundColor: color }, st]} /> : null}
      {children}
    </View>
  );
}

/** The rotating gold ring around the profile avatar. */
export function SpinRing({ size = 68, children }: { size?: number; children: React.ReactNode }) {
  const { p } = useTheme();
  const motion = useMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!motion) return;
    v.value = withRepeat(withTiming(1, { duration: 6000, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(v);
  }, [motion, v]);
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${v.value * 360}deg` }] }));
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={[{ position: "absolute", width: size, height: size }, st]}>
        <LinearGradient colors={[p.gold, p.sky, p.amber, p.gold]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, borderRadius: size / 2 }} />
      </Animated.View>
      {children}
    </View>
  );
}

/** Three dots rising and fading in turn while the Desk types. */
export function TypingDots({ color }: { color: string }) {
  const motion = useMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!motion) return;
    v.value = withRepeat(withTiming(1, { duration: 1200, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(v);
  }, [motion, v]);
  const mk = (offset: number) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useAnimatedStyle(() => {
      const k = (v.value - offset + 1) % 1;
      const up = k < 0.4 ? Math.sin((k / 0.4) * Math.PI) : 0;
      return { opacity: 0.4 + 0.6 * up, transform: [{ translateY: -4 * up }] };
    });
  const s0 = mk(0);
  const s1 = mk(0.125);
  const s2 = mk(0.25);
  const dot: ViewStyle = { width: 7, height: 7, borderRadius: 4, backgroundColor: color };
  return (
    <View style={{ flexDirection: "row", gap: 4 }} accessibilityLabel="Desk is typing">
      <Animated.View style={[dot, s0]} />
      <Animated.View style={[dot, s1]} />
      <Animated.View style={[dot, s2]} />
    </View>
  );
}
