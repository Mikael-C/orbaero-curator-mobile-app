import { useTheme } from "@/theme/ThemeProvider";
import React, { useState } from "react";
import { leaveServer } from "@/lib/nav";
import { getApiUrl, getWebUrl, normalizeApiUrl, saveConfig } from "@/lib/config";
import { Button, Card, Field, Mu, Notice, Screen, toast } from "@/components/ui";

/**
 * Where the app finds the OrbAero backend and the web portal. Usually set once in .env
 * (EXPO_PUBLIC_API_URL, EXPO_PUBLIC_WEB_URL); this screen changes it on this phone.
 */
export default function ServerSettings() {
  useTheme();
  const [apiUrl, setApiUrl] = useState(getApiUrl());
  const [webUrl, setWebUrl] = useState(getWebUrl());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  const test = async () => {
    const base = normalizeApiUrl(apiUrl);
    if (!/^https?:\/\//i.test(base)) return setResult({ tone: "bad", text: "Enter the backend address, starting with https:// (or http:// on your own network)." });
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch(`${base}/health`);
      setResult(res.ok ? { tone: "ok", text: "The backend answered. You can save." } : { tone: "bad", text: `The backend answered with ${res.status}. Check the address.` });
    } catch {
      setResult({ tone: "bad", text: "The backend could not be reached from this phone." });
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!/^https?:\/\//i.test(apiUrl.trim())) return setResult({ tone: "bad", text: "Enter the backend address, starting with https://." });
    if (webUrl.trim() && !/^https?:\/\//i.test(webUrl.trim())) return setResult({ tone: "bad", text: "The web portal address must start with https://." });
    await saveConfig({ apiUrl, webUrl });
    toast("Server settings saved.");
    leaveServer();
  };

  return (
    <Screen>
      <Card>
        <Field
          label="Backend (API) address"
          value={apiUrl}
          onChangeText={setApiUrl}
          autoCapitalize="none"
          keyboardType="url"
          placeholder="https://orbaero-backend.onrender.com"
          hint="The same address the web portal uses (NEXT_PUBLIC_API_URL). /api is added if missing."
        />
        <Field
          label="Web portal address"
          value={webUrl}
          onChangeText={setWebUrl}
          autoCapitalize="none"
          keyboardType="url"
          placeholder="https://portal.orbaero.com"
          hint="Used for client signing links, client trip pages, card payments, documents and the full airport list."
        />
        {result ? <Notice tone={result.tone}>{result.text}</Notice> : null}
        <Button title={busy ? "Testing…" : "Test the connection"} onPress={test} disabled={busy} full style={{ marginBottom: 8 }} />
        <Button title="Save" variant="primary" onPress={save} full />
      </Card>
      <Mu>On a phone, "localhost" is the phone itself. For a backend on your computer, use the computer's network address, for example http://192.168.1.20:5000.</Mu>
    </Screen>
  );
}
