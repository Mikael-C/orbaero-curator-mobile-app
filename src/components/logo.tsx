/**
 * OrbAero logo B, "outbound loop" (build pack › Logo): a bold C with a dotted flight path from its lower tip and
 * a small plane at the end. Used as given, never redrawn. Below 40 px the strokes thicken so it stays visible.
 */
import React from "react";
import { Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { brand } from "@/theme/tokens";
import { F } from "@/theme/typography";

const PLANE = "M10 0 L-1 -1.8 L-4.5 -8 L-6.5 -8 L-4 -1.8 L-8 -1.6 L-9.5 -4 L-11 -4 L-10 0 L-11 4 L-9.5 4 L-8 1.6 L-4 1.8 L-6.5 8 L-4.5 8 L-1 1.8 Z";

/** on: "light" = ink navy and gold on a light background; "navy" = gold on navy. */
export function LogoMark({ size = 48, on = "light", ink, accent }: { size?: number; on?: "light" | "navy"; ink?: string; accent?: string }) {
  const small = size < 40;
  const INK = ink || (on === "navy" ? brand.goldOnNavy : brand.navy);
  const ACCENT = accent || (on === "navy" ? brand.goldOnNavy : brand.gold);
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Path d="M153.6 55 A70 70 0 1 0 153.6 145" fill="none" stroke={INK} strokeWidth={small ? 18 : 14} />
      <Path
        d="M153.6 145 C 195 130, 200 60, 165 38"
        fill="none"
        stroke={ACCENT}
        strokeWidth={small ? 6 : 3.5}
        strokeDasharray={small ? "10 8" : "7 6"}
        strokeLinecap="round"
      />
      <Path transform={`translate(165 38) rotate(-148) scale(${small ? 1.9 : 1.2})`} fill={ACCENT} d={PLANE} />
    </Svg>
  );
}

/** Mark with the "OrbAero" wordmark to its right at about 75 % of the mark's height. */
export function Logo({ size = 40, on = "light", color }: { size?: number; on?: "light" | "navy"; color?: string }) {
  const word = color || (on === "navy" ? brand.goldOnNavy : brand.navy);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: size * 0.2 }} accessibilityRole="image" accessibilityLabel="OrbAero">
      <LogoMark size={size} on={on} ink={color} />
      <Text style={{ fontFamily: F.serif600, fontSize: size * 0.75, lineHeight: size * 0.85, color: word }}>OrbAero</Text>
    </View>
  );
}
