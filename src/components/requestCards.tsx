/** Pieces of the request and quote cards (screen 03): route line, quote journey and "the desk is sourcing". */
import React from "react";
import { Text, View } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { alpha } from "@/theme/tokens";
import { F } from "@/theme/typography";
import { moneyShort } from "@/lib/format";
import { placesOf } from "@/lib/places";
import { RadarSweep, ShimmerBar } from "./motion";

/** "LFMN ✈ EDDM ✈ LFPB" or "DNMM ⇄ DNEN", Sora 22. */
export function RouteCodes({ route, size = 22, accent, right }: { route: string; size?: number; accent?: string; right?: React.ReactNode }) {
  const { p } = useTheme();
  const ps = placesOf(route);
  const round = ps.length === 3 && ps[0].code === ps[2].code;
  const list = round ? [ps[0], ps[1]] : ps;
  const sep = round ? "⇄" : "✈";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }} accessibilityLabel={`Route ${list.map((x) => x.city || x.code).join(round ? " and back to " : " to ")}`}>
      {list.length === 0 ? <Text style={{ fontFamily: F.sora700, fontSize: size, color: p.text }}>—</Text> : null}
      {list.map((x, i) => (
        <React.Fragment key={`${x.code}-${i}`}>
          {i > 0 ? <Text style={{ fontSize: 14, color: accent || (round ? p.gold : p.sky) }}>{sep}</Text> : null}
          <Text style={{ fontFamily: F.sora700, fontSize: size, color: p.text }}>{x.code}</Text>
        </React.Fragment>
      ))}
      {right ? <View style={{ marginLeft: "auto" }}>{right}</View> : null}
    </View>
  );
}

/** One dot per quote version; older prices struck through, the current one sky with a glow. */
export function QuoteJourney({ versions, currency = "EUR" }: { versions: { v: string; amount: number | null }[]; currency?: string }) {
  const { p } = useTheme();
  if (!versions.length) return null;
  return (
    <View>
      <Text style={{ fontFamily: F.body600, fontSize: 11, letterSpacing: 1.3, textTransform: "uppercase", color: p.textMuted, marginBottom: 10 }}>Quote journey</Text>
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        {versions.length > 1 ? (
          <View style={{ position: "absolute", left: 12, right: 12, top: 10, height: 2, backgroundColor: p.sky, opacity: 0.6 }} />
        ) : null}
        {versions.map((q, i) => {
          const last = i === versions.length - 1;
          return (
            <View key={q.v} style={{ flex: 1, alignItems: "center", gap: 6 }} accessibilityLabel={`Version ${q.v}, ${moneyShort(q.amount, currency)}${last ? ", current" : ", replaced"}`}>
              <View
                style={
                  last
                    ? { width: 22, height: 22, borderRadius: 11, backgroundColor: p.sky, shadowColor: p.sky, shadowOpacity: 0.6, shadowRadius: 6, borderWidth: 5, borderColor: alpha(p.sky, 0.35) }
                    : { width: 22, height: 22, borderRadius: 11, backgroundColor: p.surface, borderWidth: 2, borderColor: p.locked }
                }
              />
              <Text style={{ fontFamily: F.mono500, fontSize: 10, color: p.textMuted }}>{q.v}</Text>
              <Text style={{ fontFamily: F.body700, fontSize: 12, color: last ? p.sky : p.textMuted, textDecorationLine: last ? "none" : "line-through" }}>{moneyShort(q.amount, currency)}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Shown while a request waits for its first quote. */
export function DeskSourcing({ text = "The desk is sourcing aircraft" }: { text?: string }) {
  const { p } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 16, backgroundColor: p.background }}>
      <RadarSweep size={36} color={p.sky} />
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={{ fontFamily: F.body600, fontSize: 12, color: p.text }}>{text}</Text>
        <ShimmerBar />
      </View>
    </View>
  );
}
