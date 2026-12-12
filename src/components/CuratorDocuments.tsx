/**
 * Profile › Documents: the Curator agreement, code of conduct, sales kit and cancellation table. The agreement and
 * code of conduct must be signed and acknowledged before the first request can be sent. Downloads carry the
 * Curator's name and the date. Trip documents live on each trip's timeline (screen 12).
 */
import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { escapeHtml, shareHtmlAsPdf } from "@/lib/files";
import { useLoad } from "@/lib/useLoad";
import { useTheme } from "@/theme/ThemeProvider";
import { alpha } from "@/theme/tokens";
import { F, type as TY } from "@/theme/typography";
import { Icon } from "./icons";
import { Rise } from "./motion";
import { ErrorBanner, Mu, Skeleton, confirm, toast } from "./ui";

interface SharedDoc {
  code: string;
  title: string;
  note: string;
  version: string;
  updated: string;
  kind: "agreement" | "conduct" | "kit" | "brochure" | "pdf";
  acknowledged: boolean;
  signed: boolean;
  signedAt?: string;
}

export function CuratorDocuments() {
  const { p } = useTheme();
  const { refreshMe } = useAuth();
  const { data, error, reload } = useLoad<{ shared: SharedDoc[]; user: { name: string } }>(() => api.curator.documents(), []);
  const [working, setWorking] = useState<string | null>(null);

  const open = async (code: string, forward = false) => {
    setWorking(code);
    try {
      const res = await api.curator.libraryDocument(code);
      const d = res.data || {};
      const e = escapeHtml;
      const date = new Date(d.downloadedAt || Date.now()).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
      const body = e(d.content || d.description || "").replace(/\n/g, "<br/>");
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{font-family:Helvetica,Arial,sans-serif;color:#1E2D44;margin:40px;line-height:1.55;font-size:13px}
.brand{font-family:Georgia,serif;font-size:20px;color:#1E2D44;margin-bottom:18px}.brand b{color:#B6924F}
h1{font-size:24px;margin:0 0 4px}.meta{color:#5D6B84;font-size:12px;margin-bottom:24px}
.mark{margin-top:36px;font-size:11px;color:#8C96A3;border-top:1px solid #E4DCCB;padding-top:8px}.empty{color:#8C96A3;font-style:italic}
</style></head><body>
<div class="brand">Orb<b>Aero</b></div>
<h1>${e(d.title || "")}</h1>
<div class="meta">${e(d.code || code)} · ${e(d.version || "")} · updated ${e(d.updated || "")}${
        d.signedAt ? ` · signed ${e(new Date(d.signedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }))}` : ""
      }</div>
<div>${body || '<p class="empty">The full text of this document is kept by the desk. Ask the desk for the signed copy.</p>'}</div>
<div class="mark">${forward ? "OrbAero GmbH" : `Downloaded by ${e(d.downloadedBy || data?.user?.name || "")} on ${e(date)}. Please don't forward. OrbAero GmbH.`}</div>
</body></html>`;
      await shareHtmlAsPdf(html, `${d.code || code} ${d.version || ""}`.trim());
    } catch (err: any) {
      toast(err?.message || "The document could not be opened.", "error");
    } finally {
      setWorking(null);
    }
  };
  const acknowledge = async (code: string) => {
    if (!(await confirm("Confirm you have read the Curator code of conduct and will follow it.", { title: "Acknowledge", ok: "I acknowledge" }))) return;
    setWorking(`ack-${code}`);
    try {
      await api.curator.acknowledge(code);
      await refreshMe();
      toast("Code of conduct acknowledged.");
      reload("silent");
    } catch (err: any) {
      toast(err?.message || "Could not record the acknowledgement.", "error");
    } finally {
      setWorking(null);
    }
  };
  const sign = async () => {
    if (!(await confirm("Sign the Curator agreement now? Your name and today's date are recorded.", { title: "Sign the Curator agreement", ok: "Sign" }))) return;
    setWorking("sign");
    try {
      await api.curator.signAgreement();
      await refreshMe();
      toast("Curator agreement signed.");
      reload("silent");
    } catch (err: any) {
      toast(err?.message || "Could not record the signature.", "error");
    } finally {
      setWorking(null);
    }
  };

  if (!data) return error ? <ErrorBanner text={error} onRetry={() => reload()} /> : <Skeleton rows={4} height={64} />;

  const chip = (label: string, color: string, bg: string, onPress?: () => void, busy?: boolean) => (
    <Pressable
      onPress={onPress}
      disabled={!onPress || busy}
      accessibilityRole={onPress ? "button" : "text"}
      hitSlop={8}
      style={{ minHeight: 34, minWidth: 44, paddingHorizontal: 10, borderRadius: 10, backgroundColor: bg, alignItems: "center", justifyContent: "center", opacity: busy ? 0.5 : 1 }}
    >
      <Text style={{ fontFamily: F.body700, fontSize: 11, color }}>{busy ? "…" : label}</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 8 }}>
      <Text style={[TY.label, { color: p.textMuted, marginTop: 4 }]}>Your agreement with OrbAero</Text>
      {data.shared.length === 0 ? <Mu>Nothing shared with you yet.</Mu> : null}
      {data.shared.map((d, i) => {
        let action: React.ReactNode = null;
        if (d.kind === "agreement")
          action = d.signed ? chip("Signed", p.green, alpha(p.green, 0.12), () => open(d.code), working === d.code) : chip("Read and sign", p.onGold, p.gold, sign, working === "sign");
        else if (d.kind === "conduct")
          action = d.acknowledged ? chip("Acknowledged", p.green, alpha(p.green, 0.12), () => open(d.code), working === d.code) : chip("Acknowledge", p.onGold, p.gold, () => acknowledge(d.code), working === `ack-${d.code}`);
        else if (d.kind === "kit") action = chip("Open", p.sky, alpha(p.sky, 0.12), () => open(d.code), working === d.code);
        else if (d.kind === "brochure") action = chip("PDF to forward", p.sky, alpha(p.sky, 0.12), () => open(d.code, true), working === d.code);
        else action = chip("PDF", p.text, p.surface2, () => open(d.code), working === d.code);
        return (
          <Rise key={d.code} index={i}>
            <Pressable
              onPress={() => open(d.code, d.kind === "brochure")}
              accessibilityRole="button"
              accessibilityLabel={`${d.title} ${d.version}`}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: p.surface }}
            >
              <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: p.surface2, alignItems: "center", justifyContent: "center" }}>
                <Icon name="doc" size={18} color={p.sky} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: F.body600, fontSize: 13, color: p.text }} numberOfLines={1}>
                  {d.title}
                </Text>
                <Text style={{ fontFamily: F.body500, fontSize: 11, color: p.textMuted }} numberOfLines={2}>
                  {[d.version, d.note].filter(Boolean).join(" · ")}
                </Text>
              </View>
              {action}
            </Pressable>
          </Rise>
        );
      })}
      <Mu>Downloads carry your name and the date. Trip documents are on each trip under Docs.</Mu>
    </View>
  );
}
