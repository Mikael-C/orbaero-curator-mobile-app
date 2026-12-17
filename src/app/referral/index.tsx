import React, { useState } from "react";
import { Modal, Platform, Pressable, Share, Text, View } from "react-native";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import * as Clipboard from "expo-clipboard";
import QRCode from "react-native-qrcode-svg";
import { shareHtmlAsPdf } from "@/lib/files";
import { useAuth } from "@/lib/auth";
import { dayText, money } from "@/lib/format";
import { landingUrl, loadPatron, type PatronData } from "@/lib/patron";
import { setDefaultView } from "@/lib/prefs";
import { useLoad } from "@/lib/useLoad";
import { useTheme } from "@/theme/ThemeProvider";
import { alpha, brand } from "@/theme/tokens";
import { F, type as TY } from "@/theme/typography";
import { Icon } from "@/components/icons";
import { LogoMark } from "@/components/logo";
import { GlowPulse, Rise } from "@/components/motion";
import { Avatar, ErrorBanner, Mu, PillButton, Screen, SegmentedControl, Skeleton, toast } from "@/components/ui";

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};

/** 10 Referral view (Patrons): Show my code, account status, commission summary, introductions with stage. */
export default function Referral() {
  const { p } = useTheme();
  const { me } = useAuth();
  const { data, error, reload, refreshing, onRefresh } = useLoad<PatronData>(() => loadPatron(), []);
  const [code, setCode] = useState(false);
  const first = String(me?.name || "").split(" ")[0];
  const referral = data?.code || me?.referralCode || "";
  const fee = me?.patronFeePct ?? data?.feePct ?? 3;
  const cur = data?.currency || "EUR";
  const fmt = (n: number | null | undefined) => (n === null || n === undefined ? "—" : money(n, cur));

  if (me && !me.isPatron)
    return (
      <Screen topInset>
        <Text style={[TY.heading, { color: p.text, marginBottom: 12 }]}>Referral view</Text>
        <Mu>The referral view is for Patrons.</Mu>
        <PillButton title="Back to Home" onPress={() => router.replace("/")} style={{ alignSelf: "flex-start", marginTop: 12 }} />
      </Screen>
    );

  const toFull = () => {
    setDefaultView("full");
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };
  const chip = (stage: string) => {
    const c = stage === "Earned" ? p.green : stage === "Booked" ? p.sky : stage === "Closed" ? p.textMuted : p.goldText;
    return (
      <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: stage === "Closed" ? p.surface2 : alpha(c, 0.15) }}>
        <Text style={{ fontFamily: F.body700, fontSize: 11, color: c }}>{stage}</Text>
      </View>
    );
  };

  return (
    <Screen topInset glow gap={18} refreshing={refreshing} onRefresh={onRefresh}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.body600, fontSize: 11, letterSpacing: 1.8, textTransform: "uppercase", color: p.scheme === "dark" ? "#C9B27A" : p.goldText }}>Patron · referral view</Text>
          <Text style={{ fontFamily: F.serif600, fontSize: 32, lineHeight: 36, color: p.text, marginTop: 4 }} accessibilityRole="header">
            {greeting()}
            {first ? `, ${first}` : ""}
          </Text>
        </View>
        <Pressable onPress={() => router.push("/referral/commission")} accessibilityRole="button" accessibilityLabel="Your account and commission">
          <Avatar name={me?.name || "Patron"} />
        </Pressable>
      </View>
      <SegmentedControl
        height={40}
        value="referral"
        onChange={(v) => v === "full" && toFull()}
        options={[
          { value: "full", label: "Full view" },
          { value: "referral", label: "Referral view" }
        ]}
      />

      <Rise>
        <GlowPulse color={p.gold} radius={30} period={2600} spread={14}>
          <Pressable onPress={() => setCode(true)} accessibilityRole="button" accessibilityLabel="Show my code. Whoever scans it goes straight to the OrbAero Desk">
            <View style={{ borderRadius: 30, overflow: "hidden" }}>
              <LinearGradient colors={[p.gold, p.amber]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingVertical: 26, paddingHorizontal: 20, alignItems: "center", gap: 14 }}>
                <View style={{ width: 92, height: 92, borderRadius: 24, backgroundColor: "#1A1206", alignItems: "center", justifyContent: "center" }}>
                  <Icon name="qr" size={56} color="#E8B54A" />
                </View>
                <Text style={{ fontFamily: F.sora700, fontSize: 22, color: p.onGold }}>Show my code</Text>
                <Text style={{ fontFamily: F.body600, fontSize: 13, color: p.onGold, opacity: 0.8, textAlign: "center" }}>Whoever scans it goes straight to the OrbAero Desk</Text>
              </LinearGradient>
            </View>
          </Pressable>
        </GlowPulse>
      </Rise>

      {error && !data ? <ErrorBanner text={error} onRetry={() => reload()} /> : null}

      <Rise index={1}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20, backgroundColor: p.surface }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: me?.agreementSigned ? p.green : p.gold, borderWidth: 4, borderColor: alpha(me?.agreementSigned ? p.green : p.gold, 0.18) }} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.body700, fontSize: 14, color: p.text }}>{me?.agreementSigned ? "Account active" : "Account waiting for your signature"}</Text>
            <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted, marginTop: 2 }}>
              {me?.agreementSigned ? "Agreement signed" : "Sign the agreement in Profile › Documents"} · fee {fee}% on each flight
            </Text>
          </View>
        </View>
      </Rise>

      <Rise index={2}>
        <View style={{ borderRadius: 24, backgroundColor: p.surface, padding: 18, gap: 14 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={[TY.section, { color: p.text }]}>Your commission</Text>
            <PillButton title="Details" tone="muted" onPress={() => router.push("/referral/commission")} />
          </View>
          {!data && !error ? (
            <Skeleton rows={1} height={90} />
          ) : (
            <>
              <Text style={{ fontFamily: F.sora700, fontSize: 36, lineHeight: 38, color: p.goldText }}>{fmt(data?.allocated ?? (data?.summaryAvailable ? 0 : null))}</Text>
              <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted, marginTop: -6 }}>Allocated to you this year</Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {[
                  { label: "Pending", v: data?.pending, c: p.text },
                  { label: "Paid out", v: data?.paid, c: p.green },
                  { label: "Flight credit", v: data?.credit, c: p.sky }
                ].map((x) => (
                  <View key={x.label} style={{ flex: 1, borderRadius: 14, backgroundColor: p.background, padding: 10 }}>
                    <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted }}>{x.label}</Text>
                    <Text style={{ fontFamily: F.body700, fontSize: 15, color: x.c, marginTop: 3 }}>{fmt(x.v)}</Text>
                  </View>
                ))}
              </View>
            </>
          )}
        </View>
      </Rise>

      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginHorizontal: 2 }}>
          <Text style={[TY.section, { color: p.text }]}>Your introductions</Text>
          <PillButton title="Introduce a client" tone="muted" onPress={() => router.push("/introductions")} />
        </View>
        {data && data.introductions.length === 0 ? <Mu>No introductions yet. Show your code to a client, or introduce them here.</Mu> : null}
        {(data?.introductions || []).map((x, i) => (
          <Rise key={x.id} index={i + 3}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: p.surface }}>
              <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: p.surface2, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontFamily: F.body700, fontSize: 12, color: "#C9B27A" }}>{x.client.slice(0, 1).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: F.body600, fontSize: 14, color: p.text }} numberOfLines={1}>
                  {x.client}
                </Text>
                <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }} numberOfLines={1}>
                  {x.stage === "With the desk" ? `Introduced ${dayText(x.at)}` : x.stage === "Booked" ? "Flight booked" : x.stage === "Earned" ? "Flown · commission allocated" : "Closed"}
                </Text>
              </View>
              {chip(x.stage)}
            </View>
          </Rise>
        ))}
      </View>

      <CodeScreen visible={code} onClose={() => setCode(false)} code={referral} walletPassUrl={data?.walletPassUrl || ""} />
    </Screen>
  );
}

/** Full-screen light code screen: logo, headline, the code with the logo in the centre, share and wallet. */
function CodeScreen({ visible, onClose, code, walletPassUrl }: { visible: boolean; onClose: () => void; code: string; walletPassUrl: string }) {
  const insets = useSafeAreaInsets();
  const url = landingUrl(code);
  // Messages show inside this full-screen code view (toasts sit behind it, so the buttons seemed to do nothing)
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState<"" | "share" | "wallet">("");
  const qrRef = React.useRef<any>(null);
  const share = async () => {
    if (!url) return setNote({ text: "Your code is not issued yet. Ask the desk.", bad: true });
    setBusy("share");
    setNote(null);
    const message = `Reach the OrbAero Desk for a private flight: ${url}`;
    try {
      // Android shows the message, iOS also the link preview
      await Share.share(Platform.OS === "ios" ? { message, url } : { message, title: "OrbAero" });
    } catch {
      try {
        await Clipboard.setStringAsync(url);
        setNote({ text: "Sharing is not available here, so the link was copied. Paste it into a message." });
      } catch {
        setNote({ text: `Share this link: ${url}`, bad: true });
      }
    } finally {
      setBusy("");
    }
  };
  // Apple / Google Wallet need OrbAero's pass certificate (walletPassUrl from the server). Until it is set up, the
  // card is saved as a PDF with the code, ready for Files, Photos or print.
  const wallet = async () => {
    if (!url) return setNote({ text: "Your code is not issued yet. Ask the desk.", bad: true });
    setBusy("wallet");
    setNote(null);
    try {
      if (walletPassUrl) {
        await WebBrowser.openBrowserAsync(walletPassUrl);
        return;
      }
      const png: string = await new Promise((resolve) => {
        try {
          if (qrRef.current && typeof qrRef.current.toDataURL === "function") qrRef.current.toDataURL((d: string) => resolve(String(d || "")));
          else resolve("");
        } catch {
          resolve("");
        }
      });
      const esc = (v: string) => String(v).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch] as string);
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>
        body{margin:0;font-family:-apple-system,Helvetica,Arial,sans-serif;background:#fff}
        .card{width:340px;margin:40px auto;padding:28px;border-radius:24px;background:#F4F1EA;color:#1E2D44;text-align:center;border:1px solid #E4DCCB}
        .brand{font-family:Georgia,serif;font-size:24px;letter-spacing:.02em}.h{font-family:Georgia,serif;font-size:22px;margin:18px 0}
        img{width:220px;height:220px;background:#fff;padding:12px;border-radius:18px}.code{font-family:Menlo,monospace;font-size:16px;margin-top:14px;letter-spacing:.12em}
        .u{font-size:11px;color:#5B6578;margin-top:8px;word-break:break-all}</style></head><body><div class="card">
        <div class="brand">OrbAero</div><div class="h">Scan to reach the OrbAero Desk</div>
        ${png ? `<img src="data:image/png;base64,${png}" alt="QR code"/>` : ""}
        <div class="code">${esc(code)}</div><div class="u">${esc(url)}</div></div></body></html>`;
      await shareHtmlAsPdf(html, `OrbAero card ${code}.pdf`);
    } catch (err: any) {
      setNote({ text: err?.message || "The card could not be saved.", bad: true });
    } finally {
      setBusy("");
    }
  };
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: brand.paper, alignItems: "center", paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24, paddingHorizontal: 24 }}>
        <View style={{ alignSelf: "stretch", flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <LogoMark size={28} />
            <Text style={{ fontFamily: F.serif600, fontSize: 22, color: brand.navy }}>OrbAero</Text>
          </View>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close code" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "#E4DCCB", alignItems: "center", justifyContent: "center" }}>
            <Icon name="close" size={18} color={brand.navy} strokeWidth={2.2} />
          </Pressable>
        </View>
        <Text style={{ marginTop: 48, fontFamily: F.serif600, fontSize: 30, lineHeight: 33, color: brand.navy, textAlign: "center" }}>
          Scan to reach{"\n"}the OrbAero Desk
        </Text>
        <View style={{ marginTop: 30, width: 260, height: 260, padding: 16, borderRadius: 28, backgroundColor: "#FFFFFF", shadowColor: brand.navy, shadowOpacity: 0.18, shadowRadius: 25, shadowOffset: { width: 0, height: 20 }, elevation: 8, alignItems: "center", justifyContent: "center" }}>
          {url ? (
            <>
              <QRCode value={url} size={228} color={brand.navy} backgroundColor="#FFFFFF" ecl="H" getRef={(r: any) => (qrRef.current = r)} />
              <View style={{ position: "absolute", width: 52, height: 52, borderRadius: 14, backgroundColor: brand.navy, alignItems: "center", justifyContent: "center" }}>
                <LogoMark size={34} on="navy" />
              </View>
            </>
          ) : (
            <Text style={{ fontFamily: F.body500, fontSize: 13, color: "#7A6A45", textAlign: "center" }}>Your code is being issued by the desk.</Text>
          )}
        </View>
        {code ? <Text style={{ marginTop: 16, fontFamily: F.body700, fontSize: 15, letterSpacing: 2, color: brand.navy }}>{code}</Text> : null}
        {note ? (
          <Text accessibilityRole="alert" style={{ marginTop: 14, fontFamily: F.body500, fontSize: 13, textAlign: "center", color: note.bad ? "#B42318" : "#3F6B4E" }}>
            {note.text}
          </Text>
        ) : null}
        <View style={{ marginTop: "auto", alignSelf: "stretch", flexDirection: "row", gap: 10 }}>
          <Pressable
            onPress={share}
            disabled={busy !== ""}
            accessibilityRole="button"
            style={({ pressed }) => ({ flex: 1, minHeight: 52, borderRadius: 16, backgroundColor: brand.navy, alignItems: "center", justifyContent: "center", opacity: pressed || busy === "share" ? 0.7 : 1 })}
          >
            <Text style={{ fontFamily: F.body700, fontSize: 14, color: brand.paper }}>{busy === "share" ? "Opening…" : "Share link"}</Text>
          </Pressable>
          <Pressable
            onPress={wallet}
            disabled={busy !== ""}
            accessibilityRole="button"
            style={({ pressed }) => ({ flex: 1, minHeight: 52, borderRadius: 16, borderWidth: 1.5, borderColor: brand.navy, alignItems: "center", justifyContent: "center", opacity: pressed || busy === "wallet" ? 0.7 : 1 })}
          >
            <Text style={{ fontFamily: F.body700, fontSize: 14, color: brand.navy }}>{busy === "wallet" ? "Preparing…" : walletPassUrl ? "Add to Wallet" : "Save card"}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
