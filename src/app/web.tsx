import { useTheme } from "@/theme/ThemeProvider";
import React, { useEffect, useState } from "react";
import { shareDataUrl } from "@/lib/files";
import { ActivityIndicator, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { WebView } from "react-native-webview";
import { api, currentAccessToken } from "@/lib/api";
import { getWebUrl, webLink } from "@/lib/config";
import { Button, Card, Mu, Screen, T, toast } from "@/components/ui";
import { C } from "@/components/theme";

/**
 * Documents the web portal draws on screen (quote, charter agreement, invoice, credit note, flight brief) open
 * here: the web portal page inside the app, signed in with your current session, where you tap PDF.
 * Only the short-lived access key is handed over (never the renewal key), and only to the portal's own address.
 */
/**
 * The web portal reads the session from localStorage. Its key still carries the old brand until the portal is
 * renamed (see BACKEND.md), so the app writes both the new and the old key.
 */
const PORTAL_TOKEN_KEYS = ["orbaero_access_token", ["orb", "elo_access_token"].join("")];

export default function PortalPage() {
  useTheme();
  const { path, title } = useLocalSearchParams<{ path?: string; title?: string }>();
  // A document page (/m/doc/…) sends its PDF here; it opens in the share sheet
  const isDocPage = String(path || "").startsWith("/m/doc/");
  const onMessage = async (e: { nativeEvent: { data: string } }) => {
    let msg: any = null;
    try {
      msg = JSON.parse(String(e?.nativeEvent?.data || ""));
    } catch {
      return;
    }
    if (!msg || msg.type !== "pdf" || typeof msg.dataUri !== "string") return;
    try {
      await shareDataUrl(msg.dataUri, String(msg.fileName || "Orbelo_Document.pdf"));
    } catch (err: any) {
      toast(err?.message || "The PDF could not be shared.", "error");
    }
  };
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const url = webLink(String(path || "/agent/overview"));
  const origin = getWebUrl();

  useEffect(() => {
    // A cheap call first so the session is fresh before it is handed to the page
    api.curator
      .me()
      .catch(() => undefined)
      .finally(() => {
        setToken(currentAccessToken());
        setReady(true);
      });
  }, []);

  if (!origin)
    return (
      <Screen>
        <Stack.Screen options={{ title: String(title || "Document") }} />
        <Card>
          <T>Set the web portal address in Server settings (More → Server settings) to open documents in the app.</T>
        </Card>
      </Screen>
    );

  if (!ready)
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.cream }}>
        <ActivityIndicator color={C.gold} />
      </View>
    );

  const inject = `(function(){try{if(location.origin===${JSON.stringify((origin.match(/^https?:\/\/[^/]+/i) || [origin])[0])}){${
    token ? PORTAL_TOKEN_KEYS.map((k) => `localStorage.setItem(${JSON.stringify(k)},${JSON.stringify(token)});`).join("") : ""
  }}}catch(e){}})();true;`;

  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <Stack.Screen options={{ title: String(title || "Document") }} />
      <WebView
        source={{ uri: url }}
        injectedJavaScriptBeforeContentLoaded={inject}
        startInLoadingState
        renderLoading={() => (
          <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: C.cream }}>
            <ActivityIndicator color={C.gold} />
          </View>
        )}
        originWhitelist={["*"]}
        onMessage={onMessage}
        setSupportMultipleWindows={false}
        style={{ flex: 1 }}
      />
      <View style={{ padding: 10, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.white, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Mu style={{ flex: 1 }}>{isDocPage ? "Share PDF sends the same document the web portal makes." : "Tap PDF on the page to see the document."}</Mu>
        <Button title="Open in browser" small onPress={() => WebBrowser.openBrowserAsync(url)} />
      </View>
    </View>
  );
}
