import React, { useEffect } from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import * as SystemUI from "expo-system-ui";
import { useFonts } from "expo-font";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "@/lib/auth";
import { leaveServer } from "@/lib/nav";
import { listenToNotifications, registerForPush, setupNotificationHandler } from "@/lib/push";
import { ThemeProvider, useTheme } from "@/theme/ThemeProvider";
import { FONT_FILES } from "@/theme/typography";
import { ToastHost, toast } from "@/components/ui";
import { startOutbox } from "@/lib/outbox";
import { NavHeader } from "@/components/NavHeader";
import { LockScreen, useBiometricGate } from "@/components/LockScreen";
import { LogoMark } from "@/components/logo";

SplashScreen.preventAutoHideAsync().catch(() => undefined);
setupNotificationHandler();

function RootNavigator() {
  const { p } = useTheme();
  const { status, user } = useAuth();
  const gate = useBiometricGate();

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(p.background).catch(() => undefined);
  }, [p.background]);

  useEffect(() => {
    if (status !== "loading") SplashScreen.hideAsync().catch(() => undefined);
  }, [status]);

  // Push: register after sign-in; taps open the screen they are about
  useEffect(() => {
    if (status !== "signedIn") return;
    registerForPush();
    const offPush = listenToNotifications();
    const offOutbox = startOutbox((n) => toast(`Request ${n} sent to the desk now that you are back online.`.replace("  ", " ")));
    return () => {
      offPush();
      offOutbox();
    };
  }, [status]);

  if (status === "loading") {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: p.background }}>
        <LogoMark size={96} on={p.scheme === "dark" ? "navy" : "light"} />
      </View>
    );
  }
  const signedIn = status === "signedIn";
  const mustChange = signedIn && Boolean(user?.mustChangePassword);
  // Where a blocked screen sends the user. Without this, Expo Router falls back to the "first available"
  // screen, which can be the unguarded Server settings screen, leaving the user stuck there with no way back.
  const home = !signedIn ? "login" : mustChange ? "change-password" : "(tabs)";
  const own = { headerShown: false };
  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <Stack
        screenOptions={{
          header: (props) => <NavHeader {...props} />,
          contentStyle: { backgroundColor: p.background },
          animation: "default"
        }}
      >
        <Stack.Protected guard={signedIn && !mustChange} redirectTo={home}>
          <Stack.Screen name="(tabs)" options={own} />
          <Stack.Screen name="requests/new" options={{ ...own, presentation: "fullScreenModal", animation: "slide_from_bottom", gestureEnabled: false }} />
          <Stack.Screen name="requests/[id]" options={own} />
          <Stack.Screen name="quotes/[id]" options={{ title: "Quote" }} />
          <Stack.Screen name="trips/[token]" options={own} />
          <Stack.Screen name="trip-documents/[token]" options={own} />
          <Stack.Screen name="conversation/[key]" options={{ ...own, animation: "slide_from_right" }} />
          <Stack.Screen name="wallet" options={own} />
          <Stack.Screen name="profile" options={own} />
          <Stack.Screen name="referral/index" options={own} />
          <Stack.Screen name="referral/commission" options={own} />
          <Stack.Screen name="clients/index" options={{ title: "Clients" }} />
          <Stack.Screen name="clients/[id]" options={{ title: "Client" }} />
          <Stack.Screen name="earnings" options={{ title: "Earnings" }} />
          <Stack.Screen name="documents" options={{ title: "Documents" }} />
          <Stack.Screen name="tokens" options={{ title: "Token history" }} />
          <Stack.Screen name="estimate" options={{ title: "Estimate" }} />
          <Stack.Screen name="introductions" options={{ title: "Introduce a client" }} />
          <Stack.Screen name="notifications" options={{ title: "Notifications" }} />
          <Stack.Screen name="search" options={{ title: "Search" }} />
          <Stack.Screen name="web" options={{ title: "Document" }} />
        </Stack.Protected>
        <Stack.Protected guard={mustChange} redirectTo={home}>
          <Stack.Screen name="change-password" options={{ title: "Choose your password", header: (props) => <NavHeader {...props} noBack /> }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn} redirectTo={home}>
          <Stack.Screen name="login" options={own} />
        </Stack.Protected>
        <Stack.Screen
          name="server"
          options={{ title: "Server settings", presentation: "modal", header: (props) => <NavHeader {...props} close onBack={leaveServer} /> }}
        />
      </Stack>
      {gate.locked ? <LockScreen onUnlock={gate.unlock} onSignOut={gate.signOut} /> : null}
    </View>
  );
}

function Themed() {
  const { p } = useTheme();
  return (
    <>
      <StatusBar style={p.scheme === "dark" ? "light" : "dark"} />
      <RootNavigator />
      <ToastHost />
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <Themed />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

