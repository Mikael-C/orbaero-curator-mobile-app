import React from "react";
import { Tabs } from "expo-router/js-tabs";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/theme/ThemeProvider";
import { FloatingTabBar } from "@/components/TabBar";

/**
 * Home, Requests, Trips and Inbox under a floating tab bar with the raised New request button in the middle.
 * Wallet and Profile open from the token chip and the avatar on Home.
 */
export default function TabsLayout() {
  const { me } = useAuth();
  const { p } = useTheme();
  const badge = (n?: number) => (n && n > 0 ? n : undefined);
  return (
    <Tabs
      tabBar={(props) => (
        <FloatingTabBar
          {...props}
          badges={{ requests: badge(me?.unreadRequests), trips: badge(me?.unreadTrips), inbox: badge(me?.unreadMessages) }}
        />
      )}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: p.background } }}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="requests" options={{ title: "Requests" }} />
      <Tabs.Screen name="trips" options={{ title: "Trips" }} />
      <Tabs.Screen name="inbox" options={{ title: "Inbox" }} />
      <Tabs.Screen name="more" options={{ title: "More", href: null }} />
    </Tabs>
  );
}
