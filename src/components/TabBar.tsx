/**
 * Floating bottom tab bar (build pack › BottomTabBar): 12 px from the sides, 14 px from the bottom, 68 high,
 * radius 26, blurred surface at 92 %; Home, Requests, the raised New request button, Trips, Inbox.
 */
import React, { useEffect, useState } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/theme/ThemeProvider";
import { F } from "@/theme/typography";
import { Icon, type IconName } from "./icons";

const ICON: Record<string, IconName> = { index: "home", requests: "requests", trips: "trips", inbox: "inbox" };
const LABEL: Record<string, string> = { index: "Home", requests: "Requests", trips: "Trips", inbox: "Inbox" };

export function FloatingTabBar({ state, emitter, navigateToTab, badges }: { state: any; emitter: any; navigateToTab: (key: string) => void; badges?: Record<string, number | undefined> }) {
  const { p } = useTheme();
  const insets = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const a = Keyboard.addListener("keyboardDidShow", () => setKeyboard(true));
    const b = Keyboard.addListener("keyboardDidHide", () => setKeyboard(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  if (keyboard) return null;

  const routes: any[] = state.routes.filter((r: any) => ICON[r.name]);
  const tab = (route: any) => {
    const focused = state.routes[state.index]?.key === route.key;
    const color = focused ? p.gold : p.textMuted;
    const badge = badges?.[route.name];
    const onPress = () => {
      const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
      if (!focused && !event?.defaultPrevented) navigateToTab(route.key);
    };
    return (
      <Pressable
        key={route.key}
        onPress={onPress}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={badge ? `${LABEL[route.name]}, ${badge} new` : LABEL[route.name]}
        style={{ minWidth: 56, minHeight: 52, alignItems: "center", justifyContent: "center", gap: 3 }}
      >
        <View>
          <Icon name={ICON[route.name]} size={22} color={color} strokeWidth={focused ? 2 : 1.8} />
          {badge ? (
            <View style={{ position: "absolute", top: -4, right: -9, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, backgroundColor: p.amber, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontFamily: F.body700, fontSize: 10, color: p.onGold }}>{badge > 99 ? "99+" : badge}</Text>
            </View>
          ) : null}
        </View>
        <Text style={{ fontFamily: focused ? F.body700 : F.body600, fontSize: 10, color }}>{LABEL[route.name]}</Text>
      </Pressable>
    );
  };
  const left = routes.slice(0, 2);
  const right = routes.slice(2);
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 12, right: 12, bottom: 14 + insets.bottom }}>
      <View style={{ height: 68, borderRadius: 26, overflow: "hidden", borderWidth: 1, borderColor: p.divider }}>
        <BlurView intensity={40} tint={p.scheme === "dark" ? "dark" : "light"} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: p.tabBar }]} />
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-around" }}>
          {left.map(tab)}
          <View style={{ width: 56 }} />
          {right.map(tab)}
        </View>
      </View>
      <Pressable
        onPress={() => router.push("/requests/new")}
        accessibilityRole="button"
        accessibilityLabel="New request"
        style={({ pressed }) => [
          {
            position: "absolute",
            alignSelf: "center",
            top: -9,
            width: 56,
            height: 56,
            borderRadius: 20,
            shadowColor: p.amber,
            shadowOpacity: 0.45,
            shadowRadius: 14,
            shadowOffset: { width: 0, height: 10 },
            elevation: 10
          },
          pressed && { transform: [{ scale: 0.96 }] }
        ]}
      >
        <LinearGradient colors={[p.gold, p.amber]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, borderRadius: 20, alignItems: "center", justifyContent: "center" }}>
          <Icon name="plane" size={24} color={p.onGold} />
        </LinearGradient>
      </Pressable>
    </View>
  );
}
