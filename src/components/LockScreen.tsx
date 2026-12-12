/**
 * Face ID / fingerprint unlock after the first sign-in (build pack › Account). Shown when the app opens and when it
 * comes back after five minutes away. "Sign in again" ends the session and returns to the sign-in screen.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Text, View } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { useTheme } from "@/theme/ThemeProvider";
import { F } from "@/theme/typography";
import { useAuth } from "@/lib/auth";
import { getBiometricPref, setBiometricPref } from "@/lib/prefs";
import { LogoMark } from "./logo";
import { Button, GradientButton, confirm } from "./ui";

const AWAY_MS = 5 * 60 * 1000;

export function useBiometricGate() {
  const { status, signOut } = useAuth();
  const [locked, setLocked] = useState(false);
  const [checked, setChecked] = useState(false);
  const awayAt = useRef<number | null>(null);
  const firstSignIn = useRef(false);

  const available = useCallback(async () => {
    try {
      return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
    } catch {
      return false;
    }
  }, []);

  const unlock = useCallback(async () => {
    try {
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: "Unlock OrbAero", cancelLabel: "Cancel", disableDeviceFallback: false });
      if (r.success) setLocked(false);
    } catch {
      /* stays locked; the person can sign in again */
    }
  }, []);

  // On open with a saved session: lock if unlock is switched on
  useEffect(() => {
    if (status === "loading") return;
    if (status !== "signedIn") {
      setLocked(false);
      setChecked(true);
      firstSignIn.current = true;
      return;
    }
    let alive = true;
    (async () => {
      const pref = await getBiometricPref();
      const can = await available();
      if (!alive) return;
      if (pref && can && !firstSignIn.current) setLocked(true);
      // First sign-in on this phone: offer it once
      if (pref === null && can && firstSignIn.current) {
        const yes = await confirm("Use Face ID or your fingerprint to unlock OrbAero next time?", { title: "Quick unlock", ok: "Use it" });
        await setBiometricPref(yes);
      }
      setChecked(true);
    })();
    return () => {
      alive = false;
    };
  }, [status, available]);

  useEffect(() => {
    if (locked) unlock();
  }, [locked, unlock]);

  // Back after five minutes away: lock again
  useEffect(() => {
    const sub = AppState.addEventListener("change", async (s) => {
      if (s === "background") awayAt.current = Date.now();
      if (s === "active" && awayAt.current && Date.now() - awayAt.current > AWAY_MS && status === "signedIn") {
        awayAt.current = null;
        if ((await getBiometricPref()) && (await available())) setLocked(true);
      }
    });
    return () => sub.remove();
  }, [status, available]);

  return { locked: locked && status === "signedIn", checked, unlock, signOut };
}

export function LockScreen({ onUnlock, onSignOut }: { onUnlock: () => void; onSignOut: () => void }) {
  const { p } = useTheme();
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: p.background, alignItems: "center", justifyContent: "center", padding: 32, gap: 18 }}>
      <LogoMark size={84} on={p.scheme === "dark" ? "navy" : "light"} />
      <Text style={{ fontFamily: F.serif600, fontSize: 32, color: p.text }}>OrbAero</Text>
      <Text style={{ fontFamily: F.body500, fontSize: 14, color: p.textMuted, textAlign: "center" }}>Unlock with Face ID or your fingerprint.</Text>
      <GradientButton title="Unlock" onPress={onUnlock} style={{ alignSelf: "stretch" }} />
      <Button title="Sign in again" variant="outline" onPress={onSignOut} full />
    </View>
  );
}
