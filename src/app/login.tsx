import React, { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getApiUrl } from "@/lib/config";
import { isEmail } from "@/lib/format";
import { useTheme } from "@/theme/ThemeProvider";
import { F } from "@/theme/typography";
import { LogoMark } from "@/components/logo";
import { Rise } from "@/components/motion";
import { Button, ErrorBanner, Field, GradientButton, Mu, Notice, Screen, Sheet, toast } from "@/components/ui";

/** Sign in with email and password (the same account as the web portal); Forgot password sends an email link. */
export default function Login() {
  const { p } = useTheme();
  const { signIn, notice } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [forgot, setForgot] = useState(false);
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
    <Screen topInset glow>
      <Rise>
        <View style={{ alignItems: "center", marginTop: 40, marginBottom: 32, gap: 10 }}>
          <LogoMark size={88} on={p.scheme === "dark" ? "navy" : "light"} />
          <Text style={{ fontFamily: F.serif600, fontSize: 40, lineHeight: 44, color: p.text }}>OrbAero</Text>
          <Text style={{ fontFamily: F.body600, fontSize: 11, letterSpacing: 2.4, textTransform: "uppercase", color: p.textMuted }}>Curator</Text>
        </View>
      </Rise>
      {notice ? (
        <View style={{ padding: 16, borderRadius: 18, backgroundColor: p.surface, marginBottom: 14, gap: 4, borderWidth: 1, borderColor: p.border }} accessibilityRole="alert">
          <Text style={{ fontFamily: F.sora600, fontSize: 15, color: p.text }}>{/ended/i.test(notice) ? "Sign in again" : "Please note"}</Text>
          <Text style={{ fontFamily: F.body500, fontSize: 13, color: p.textMuted }}>{notice}</Text>
        </View>
      ) : null}
      {noServer ? <ErrorBanner text="Set the server address first." onRetry={() => router.push("/server")} /> : null}
      <View style={{ padding: 18, borderRadius: 24, backgroundColor: p.surface, borderWidth: 1, borderColor: p.border }}>
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="you@email.com" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" onSubmitEditing={submit} />
        {error ? <Notice tone="bad">{error}</Notice> : null}
        <GradientButton title={busy ? "Signing in…" : "Sign in"} onPress={submit} disabled={busy} busy={busy} />
        <Button title="Forgot password?" variant="ghost" onPress={() => setForgot(true)} style={{ marginTop: 6 }} />
      </View>
      <View style={{ alignItems: "center", marginTop: 14, gap: 10 }}>
        <Button title="Server settings" variant="outline" small onPress={() => router.push("/server")} />
        <Mu style={{ textAlign: "center" }}>Use the account the desk set up for you.</Mu>
      </View>
      <ForgotSheet visible={forgot} initial={email} onClose={() => setForgot(false)} />
    </Screen>
  );
}

function ForgotSheet({ visible, initial, onClose }: { visible: boolean; initial: string; onClose: () => void }) {
  const [email, setEmail] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  React.useEffect(() => {
    if (visible) {
      setEmail(initial);
      setSent(false);
    }
  }, [visible, initial]);
  const send = async () => {
    if (!isEmail(email)) return toast("Enter the email you sign in with.", "error");
    setBusy(true);
    try {
      await api.auth.forgotPassword(email.trim().toLowerCase());
      setSent(true);
    } catch (err: any) {
      if (err?.status === 404) toast("Password reset by email is not switched on yet. Ask the desk to reset it.", "error");
      else toast(err?.message || "The email could not be sent.", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} title="Forgot password" onClose={onClose} footer={sent ? <GradientButton title="Done" onPress={onClose} /> : <GradientButton title={busy ? "Sending…" : "Email me a reset link"} onPress={send} disabled={busy} busy={busy} />}>
      {sent ? (
        <Mu>If an account exists for {email.trim()}, a link to choose a new password is on its way. Check your inbox.</Mu>
      ) : (
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="you@email.com" autoFocus />
      )}
    </Sheet>
  );
}
