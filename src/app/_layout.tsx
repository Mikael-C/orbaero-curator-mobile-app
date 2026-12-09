import React from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "@/lib/auth";
import { leaveServer } from "@/lib/nav";
import { ToastHost } from "@/components/ui";
import { C } from "@/components/theme";

function RootNavigator() {
  const { status, user } = useAuth();
  if (status === "loading") {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.cream }}>
        <Text style={{ fontSize: 22, fontWeight: "700", letterSpacing: 2, color: C.ink, marginBottom: 16 }}>ORBAERO</Text>
        <ActivityIndicator color={C.gold} />
      </View>
    );
  }
  const signedIn = status === "signedIn";
  const mustChange = signedIn && Boolean(user?.mustChangePassword);
  // Where a blocked screen sends the user. Without this, Expo Router falls back to the "first available"
  // screen, which can be the unguarded Server settings screen, leaving the user stuck there with no way back.
  const home = !signedIn ? "login" : mustChange ? "change-password" : "(tabs)";
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: C.white },
        headerTintColor: C.ink,
        headerTitleStyle: { fontWeight: "600" },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: C.cream },
        headerBackTitle: "Back"
      }}
    >
      <Stack.Protected guard={signedIn && !mustChange} redirectTo={home}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="requests/new" options={{ title: "New request" }} />
        <Stack.Screen name="requests/[id]" options={{ title: "Request" }} />
        <Stack.Screen name="quotes/[id]" options={{ title: "Quote" }} />
        <Stack.Screen name="trips/[token]" options={{ title: "Trip" }} />
        <Stack.Screen name="clients/index" options={{ title: "Clients" }} />
        <Stack.Screen name="clients/[id]" options={{ title: "Client" }} />
        <Stack.Screen name="earnings" options={{ title: "Earnings" }} />
        <Stack.Screen name="documents" options={{ title: "Documents" }} />
        <Stack.Screen name="tokens" options={{ title: "Tokens" }} />
        <Stack.Screen name="estimate" options={{ title: "Price estimate" }} />
        <Stack.Screen name="introductions" options={{ title: "Introductions" }} />
        <Stack.Screen name="notifications" options={{ title: "Notifications" }} />
        <Stack.Screen name="search" options={{ title: "Search" }} />
        <Stack.Screen name="web" options={{ title: "Document" }} />
      </Stack.Protected>
      <Stack.Protected guard={mustChange} redirectTo={home}>
        <Stack.Screen name="change-password" options={{ title: "Choose your password", headerBackVisible: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn} redirectTo={home}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Screen
        name="server"
        options={{
          title: "Server settings",
          presentation: "modal",
          headerLeft: () => (
            <Text onPress={leaveServer} style={{ color: C.ink, fontSize: 16, paddingHorizontal: 4 }}>
              Close
            </Text>
          )
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <RootNavigator />
        <ToastHost />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
