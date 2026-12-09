import React from "react";
import { Image, Text, type ColorValue, type ImageSourcePropType } from "react-native";
import { Tabs } from "expo-router/js-tabs";
import { useAuth } from "@/lib/auth";
import { HeaderRight, HeaderTitle } from "@/components/header";
import { C } from "@/components/theme";

/** Tab icons: line icons, filled when the tab is open. Black PNGs (1x/2x/3x) tinted with the tab colour. */
const ICONS: Record<string, { on: ImageSourcePropType; off: ImageSourcePropType }> = {
  home: { on: require("../../../assets/tabs/home-active.png"), off: require("../../../assets/tabs/home.png") },
  requests: { on: require("../../../assets/tabs/requests-active.png"), off: require("../../../assets/tabs/requests.png") },
  trips: { on: require("../../../assets/tabs/trips-active.png"), off: require("../../../assets/tabs/trips.png") },
  inbox: { on: require("../../../assets/tabs/inbox-active.png"), off: require("../../../assets/tabs/inbox.png") }
};
const MORE = { on: require("../../../assets/tabs/more-active.png"), off: require("../../../assets/tabs/more.png") };

const icon = (name: keyof typeof ICONS | "more") =>
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    const set = name === "more" ? MORE : ICONS[name];
    return <Image source={focused ? set.on : set.off} style={{ width: 26, height: 26, tintColor: color as string }} resizeMode="contain" />;
  };

const label = (text: string) =>
  function TabLabel({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Text style={{ color, fontSize: 12, fontWeight: focused ? "700" : "500", marginTop: 2 }}>{text}</Text>;
  };

/** The web portal's top menu as tabs: Home (always gold), Requests, Trips, Inbox, and More for the rest. */
export default function TabsLayout() {
  const { me } = useAuth();
  const badge = (n?: number) => (n && n > 0 ? n : undefined);
  return (
    <Tabs
      screenOptions={{
        headerTitle: () => <HeaderTitle />,
        headerTitleAlign: "left",
        headerRight: () => <HeaderRight />,
        headerStyle: { backgroundColor: C.white },
        headerShadowVisible: false,
        tabBarActiveTintColor: C.ink,
        tabBarInactiveTintColor: C.mute,
        tabBarStyle: { backgroundColor: C.white, borderTopColor: C.line, paddingTop: 6 },
        tabBarBadgeStyle: { backgroundColor: C.gold, color: C.white, fontSize: 11 },
        sceneStyle: { backgroundColor: C.cream }
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Home", tabBarIcon: icon("home"), tabBarLabel: label("Home"), tabBarActiveTintColor: C.gold, tabBarInactiveTintColor: C.gold }}
      />
      <Tabs.Screen name="requests" options={{ title: "Requests", tabBarIcon: icon("requests"), tabBarLabel: label("Requests"), tabBarBadge: badge(me?.unreadRequests) }} />
      <Tabs.Screen name="trips" options={{ title: "Trips", tabBarIcon: icon("trips"), tabBarLabel: label("Trips"), tabBarBadge: badge(me?.unreadTrips) }} />
      <Tabs.Screen name="inbox" options={{ title: "Inbox", tabBarIcon: icon("inbox"), tabBarLabel: label("Inbox"), tabBarBadge: badge(me?.unreadMessages) }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: icon("more"), tabBarLabel: label("More") }} />
    </Tabs>
  );
}
