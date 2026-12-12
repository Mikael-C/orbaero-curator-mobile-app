/**
 * Curator card (screen 06): 212 px, navy-to-bronze gradient, gold border, logo, name and a gold sheen. Tapping it
 * flips to the verify code; scanning that opens a page showing only the first name and "Verified".
 */
import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import QRCode from "react-native-qrcode-svg";
import { brand } from "@/theme/tokens";
import { F } from "@/theme/typography";
import { LogoMark } from "./logo";
import { Sheen, useMotion } from "./motion";

export function CuratorCard({ name, verifyUrl }: { name: string; verifyUrl: string }) {
  const motion = useMotion();
  const [front, setFront] = useState(true);
  const v = useSharedValue(0);
  const flip = () => {
    const next = !front;
    setFront(next);
    v.value = motion ? withTiming(next ? 0 : 1, { duration: 500, easing: Easing.out(Easing.cubic) }) : next ? 0 : 1;
  };
  const frontStyle = useAnimatedStyle(() => ({ opacity: v.value < 0.5 ? 1 : 0, transform: [{ perspective: 900 }, { rotateY: `${interpolate(v.value, [0, 1], [0, 180])}deg` }] }));
  const backStyle = useAnimatedStyle(() => ({ opacity: v.value >= 0.5 ? 1 : 0, transform: [{ perspective: 900 }, { rotateY: `${interpolate(v.value, [0, 1], [-180, 0])}deg` }] }));
  const first = String(name || "").split(" ")[0] || "Curator";
  return (
    <Pressable
      onPress={flip}
      accessibilityRole="button"
      accessibilityLabel={front ? "Curator card. Tap to show your verify code" : "Verify code. Tap to show the card"}
      style={{ height: 212, borderRadius: 24, shadowColor: "#000", shadowOpacity: 0.5, shadowRadius: 25, shadowOffset: { width: 0, height: 20 }, elevation: 12 }}
    >
      <Animated.View style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backfaceVisibility: "hidden" }, frontStyle]} pointerEvents={front ? "auto" : "none"}>
        <LinearGradient
          colors={["#1E2D44", "#0E1630", "#2A1F0E"]}
          locations={[0, 0.55, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ flex: 1, borderRadius: 24, borderWidth: 1, borderColor: "rgba(232,181,74,0.45)", padding: 20, justifyContent: "space-between", overflow: "hidden" }}
        >
          <Sheen />
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontFamily: F.serif600, fontSize: 22, lineHeight: 24, color: "#F5CB6E" }}>OrbAero</Text>
            <Text style={{ fontFamily: F.body600, fontSize: 10, letterSpacing: 2.4, textTransform: "uppercase", color: "#C9B27A" }}>Curator</Text>
          </View>
          <LogoMark size={74} ink="#E8B54A" accent="#F5CB6E" />
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.sora600, fontSize: 18, color: "#F4F1EA" }} numberOfLines={1}>
                {name || "Curator"}
              </Text>
              <Text style={{ fontFamily: F.mono500, fontSize: 11, color: "#9AA6BF", marginTop: 2 }}>Tap to show your code</Text>
            </View>
            <Text style={{ fontFamily: F.body500, fontSize: 11, color: "#C9B27A" }}>Let's Fly</Text>
          </View>
        </LinearGradient>
      </Animated.View>
      <Animated.View style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backfaceVisibility: "hidden" }, backStyle]} pointerEvents={front ? "none" : "auto"}>
        <View style={{ flex: 1, borderRadius: 24, backgroundColor: brand.paper, padding: 20, flexDirection: "row", alignItems: "center", gap: 18 }}>
          <View style={{ padding: 8, borderRadius: 14, backgroundColor: "#FFFFFF" }}>
            {verifyUrl ? <QRCode value={verifyUrl} size={130} color={brand.navy} backgroundColor="#FFFFFF" ecl="M" /> : <View style={{ width: 130, height: 130, alignItems: "center", justifyContent: "center" }}><Text style={{ fontFamily: F.body500, fontSize: 11, color: "#7A6A45", textAlign: "center" }}>Your verify code is being issued by the desk.</Text></View>}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.body600, fontSize: 11, letterSpacing: 2.2, textTransform: "uppercase", color: "#7A6A45" }}>Scan to verify</Text>
            <Text style={{ fontFamily: F.sora700, fontSize: 20, color: "#1A1206", marginTop: 6 }} numberOfLines={1}>
              {first}
            </Text>
            <Text style={{ fontFamily: F.body700, fontSize: 13, color: "#2E8B57", marginTop: 4 }}>✓ Verified</Text>
          </View>
        </View>
      </Animated.View>
    </Pressable>
  );
}
