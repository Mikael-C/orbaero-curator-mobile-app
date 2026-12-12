import { useTheme } from "@/theme/ThemeProvider";
import React, { useState } from "react";
import { api, saveSession } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Button, Card, Field, Mu, Notice, Screen, T, toast , GradientButton } from "@/components/ui";

/** First sign-in with a password someone else set: choose your own before anything else opens. */
export default function ChangePassword() {
  useTheme();
  const { passwordChanged, signOut } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setError("");
    if (next.length < 8) return setError("Choose a password of at least 8 characters.");
    if (next !== repeat) return setError("The two new passwords are not the same.");
    if (next === current) return setError("Choose a password that differs from the one you were given.");
    setBusy(true);
    try {
      const res = await api.auth.changePassword(current, next);
      if (res?.data?.accessToken) await saveSession({ accessToken: res.data.accessToken, refreshToken: res.data.refreshToken });
      toast("Password changed.");
      passwordChanged();
    } catch (err: any) {
      setError(err?.message || "The password could not be changed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Card>
        <T style={{ marginBottom: 12 }}>Your account was set up with a password chosen by someone else. Please choose your own before you continue.</T>
        <Field label="Current password" value={current} onChangeText={setCurrent} secureTextEntry autoCapitalize="none" />
        <Field label="New password" value={next} onChangeText={setNext} secureTextEntry autoCapitalize="none" hint="At least 8 characters." />
        <Field label="Repeat the new password" value={repeat} onChangeText={setRepeat} secureTextEntry autoCapitalize="none" onSubmitEditing={submit} />
        {error ? <Notice tone="bad">{error}</Notice> : null}
        <GradientButton title={busy ? "Saving…" : "Save password"} onPress={submit} disabled={busy} busy={busy} />
      </Card>
      <Button title="Sign out" variant="ghost" onPress={signOut} full />
    </Screen>
  );
}
