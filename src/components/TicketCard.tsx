/**
 * Boarding-pass card (build pack › TicketCard): gold top part with client, aircraft, codes in Sora 36 and the
 * plane moving between them; a dashed divider with two round notches cut in the page colour; the bottom part.
 */
import React from "react";
import { Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/theme/ThemeProvider";
import { F } from "@/theme/typography";
import { Sheen, TicketPlane } from "./motion";

const INK = "#1A1206";

export function TicketCard({
  topLeft,
  topRight,
  from,
  to,
  fromLine,
  toLine,
  cells
}: {
  topLeft: string;
  topRight: string;
  from: string;
  to: string;
  fromLine: string;
  toLine: string;
  cells: { label: string; value: string }[];
}) {
  const { p } = useTheme();
  return (
    <View style={{ borderRadius: 26, overflow: "hidden" }} accessibilityRole="summary" accessibilityLabel={`${from} to ${to}. ${fromLine}. ${toLine}. ${cells.map((c) => `${c.label} ${c.value}`).join(". ")}`}>
      <LinearGradient colors={["#F5CB6E", "#E8A040"]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }}>
        <Sheen color="rgba(255,255,255,0.35)" />
        <View style={{ paddingHorizontal: 18, paddingTop: 18, paddingBottom: 14 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
            <Text style={{ fontFamily: F.body700, fontSize: 11, letterSpacing: 1.3, textTransform: "uppercase", color: INK, flexShrink: 1 }} numberOfLines={1}>
              {topLeft}
            </Text>
            <Text style={{ fontFamily: F.body700, fontSize: 11, letterSpacing: 1.3, textTransform: "uppercase", color: INK, flexShrink: 1, textAlign: "right" }} numberOfLines={1}>
              {topRight}
            </Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 }}>
            <View>
              <Text style={{ fontFamily: F.sora700, fontSize: 36, lineHeight: 38, color: INK }}>{from}</Text>
              <Text style={{ fontFamily: F.body600, fontSize: 12, color: INK, marginTop: 4 }}>{fromLine}</Text>
            </View>
            <TicketPlane color={INK} />
            <View style={{ alignItems: "flex-end" }}>
              <Text style={{ fontFamily: F.sora700, fontSize: 36, lineHeight: 38, color: INK }}>{to}</Text>
              <Text style={{ fontFamily: F.body600, fontSize: 12, color: INK, marginTop: 4 }}>{toLine}</Text>
            </View>
          </View>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: p.background, marginLeft: -10 }} />
          <View style={{ flex: 1, borderTopWidth: 2, borderStyle: "dashed", borderColor: "rgba(26,18,6,0.3)" }} />
          <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: p.background, marginRight: -10 }} />
        </View>
        <View style={{ flexDirection: "row", paddingHorizontal: 18, paddingTop: 12, paddingBottom: 16, gap: 8 }}>
          {cells.map((c) => (
            <View key={c.label} style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.body500, fontSize: 11, color: INK, opacity: 0.7 }}>{c.label}</Text>
              <Text style={{ fontFamily: F.body700, fontSize: 13, color: INK, marginTop: 2 }} numberOfLines={1}>
                {c.value}
              </Text>
            </View>
          ))}
        </View>
      </LinearGradient>
    </View>
  );
}
