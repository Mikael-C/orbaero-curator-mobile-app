import React, { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "@/lib/auth";
import { getApiUrl } from "@/lib/config";
import { Button, Card, Field, LinkText, Mu, Notice, Screen } from "@/components/ui";
import { C } from "@/components/theme";

/** Sign in with the same email and password as the web Curator portal. */
export default function Login() {
  const { signIn, notice } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const noServer = !getApiUrl();

  const submit = async () => {
    if (!email.trim() || !password) return setError("Enter your email and password.");
    setBusy(true);
    setError("");
    try {
      await signIn(email, password);
    } catch (err: any) {
      setError(err?.message || "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={{ alignItems: "center", marginTop: 56, marginBottom: 28 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 18, height: 18, borderRadius: 4, backgroundColor: C.gold }} />
          <Text style={{ fontSize: 26, fontWeight: "700", letterSpacing: 3, color: C.ink }}>ORBAERO</Text>
        </View>
        <Text style={{ color: C.sub, marginTop: 6, fontSize: 15 }}>Curator portal</Text>
      </View>
      <Card>
        {notice ? <Notice tone="warn">{notice}</Notice> : null}
        {noServer ? <Notice tone="warn">Set the server address first: tap Server settings below.</Notice> : null}
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="you@email.com" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" onSubmitEditing={submit} />
        {error ? <Notice tone="bad">{error}</Notice> : null}
        <Button title={busy ? "Signing in…" : "Sign in"} variant="primary" onPress={submit} disabled={busy} full />
      </Card>
      <View style={{ alignItems: "center", marginTop: 8, gap: 8 }}>
        <LinkText onPress={() => router.push("/server")}>Server settings</LinkText>
        <Mu style={{ textAlign: "center" }}>Use the account the desk set up for you. Forgot your password? Ask the desk to reset it.</Mu>
      </View>
    </Screen>
  );
}
