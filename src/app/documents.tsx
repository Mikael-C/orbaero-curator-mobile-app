import React, { useMemo, useState } from "react";
import { View } from "react-native";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { escapeHtml, shareHtmlAsPdf } from "@/lib/files";
import { refText, type Ref } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { Actions, Button, Card, Field, LinkText, LoadState, Mu, Pill, RefId, Row, Screen, T, confirm, toast } from "@/components/ui";
import { openPortalDocument } from "@/components/curator";

interface SharedDoc {
  code: string;
  title: string;
  note: string;
  noteBold: boolean;
  version: string;
  updated: string;
  kind: "agreement" | "conduct" | "kit" | "brochure" | "pdf";
  acknowledged: boolean;
  signed: boolean;
}
interface DeskDoc {
  key: string;
  label: string;
  ref: Ref;
  title: string;
  version: string;
  updated: string;
  bookingId: string;
  docType: string;
}
interface DocsData {
  shared: SharedDoc[];
  desk: DeskDoc[];
  user: { name: string; email: string };
}

const PAGE = 10;

/** Documents (web: AgentDocumentsView): your agreement with OrbAero and the documents the desk produced for your trips. */
export default function Documents() {
  const { refreshMe } = useAuth();
  const { data, error, loading, reload, refreshing, onRefresh } = useLoad<DocsData>(() => api.curator.documents(), []);
  const [working, setWorking] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sharedPage, setSharedPage] = useState(1);
  const [deskPage, setDeskPage] = useState(1);
  const q = query.trim().toLowerCase();
  const sharedRows = useMemo(() => (data?.shared || []).filter((d) => !q || [d.title, d.note, d.code, d.version, d.updated].filter(Boolean).join(" ").toLowerCase().includes(q)), [data, q]);
  const deskRows = useMemo(() => (data?.desk || []).filter((d) => !q || [d.label, refText(d.ref), d.title, d.version, d.updated].filter(Boolean).join(" ").toLowerCase().includes(q)), [data, q]);

  /** A shared document as a PDF carrying the Curator's name and the date (web: printLibraryDocument) */
  const openShared = async (code: string, forward = false) => {
    setWorking(code);
    try {
      const res = await api.curator.libraryDocument(code);
      const d = res.data || {};
      const e = escapeHtml;
      const date = new Date(d.downloadedAt || Date.now()).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
      const body = e(d.content || d.description || "").replace(/\n/g, "<br/>");
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{font-family:Helvetica,Arial,sans-serif;color:#0B121C;margin:40px;line-height:1.55;font-size:13px}
h1{font-size:24px;margin:0 0 4px}.meta{color:#5F6E82;font-size:12px;margin-bottom:24px}
.mark{margin-top:36px;font-size:11px;color:#8C96A3;border-top:1px solid #E3E7EC;padding-top:8px}.empty{color:#8C96A3;font-style:italic}
</style></head><body>
<h1>${e(d.title || "")}</h1>
<div class="meta">${e(d.code || code)} · ${e(d.version || "")} · updated ${e(d.updated || "")}${
        d.signedAt ? ` · signed ${e(new Date(d.signedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }))}` : ""
      }</div>
<div>${body || '<p class="empty">The full text of this document is kept by the desk. Ask the desk for the signed copy.</p>'}</div>
<div class="mark">${forward ? "For the client" : `Downloaded by ${e(d.downloadedBy || data?.user?.name || "")} on ${e(date)}. Please don't forward.`}</div>
</body></html>`;
      await shareHtmlAsPdf(html, `${d.code || code} ${d.version || ""}`.trim());
    } catch (err: any) {
      toast(err?.message || "The document could not be opened.", "error");
    } finally {
      setWorking(null);
    }
  };
  const acknowledge = async (code: string) => {
    setWorking(`ack-${code}`);
    try {
      await api.curator.acknowledge(code);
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

  const link = (label: string, onPress: () => void, key: string) => (
    <LinkText key={label} onPress={onPress} disabled={working === key}>
      {working === key ? "…" : label}
    </LinkText>
  );
  const pager = (page: number, total: number, set: (n: number) => void) => {
    const pages = Math.max(1, Math.ceil(total / PAGE));
    if (pages <= 1) return null;
    return (
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10 }}>
        <Mu>
          {(page - 1) * PAGE + 1}–{Math.min(page * PAGE, total)} of {total}
        </Mu>
        <Actions>
          <Button title="‹ Prev" small disabled={page <= 1} onPress={() => set(page - 1)} />
          <Button title="Next ›" small disabled={page >= pages} onPress={() => set(page + 1)} />
        </Actions>
      </View>
    );
  };

  const sp = Math.min(sharedPage, Math.max(1, Math.ceil(sharedRows.length / PAGE)));
  const dp = Math.min(deskPage, Math.max(1, Math.ceil(deskRows.length / PAGE)));

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Field
        value={query}
        onChangeText={(v) => {
          setQuery(v);
          setSharedPage(1);
          setDeskPage(1);
        }}
        placeholder="Search documents, trip or quote"
        autoCapitalize="none"
      />
      {!data ? (
        <LoadState loading={loading} error={error} onRetry={() => reload()} />
      ) : (
        <>
          <Card title="Your agreement with OrbAero">
            {sharedRows.length === 0 ? <Mu>{q ? "No shared document matches your search." : "Nothing shared with you yet."}</Mu> : null}
            {sharedRows.slice((sp - 1) * PAGE, sp * PAGE).map((d, i) => (
              <Row
                key={d.code}
                first={i === 0}
                align="flex-start"
                label={
                  <View>
                    <T>
                      {d.title} {d.version ? <Mu>{d.version}</Mu> : null}
                    </T>
                    {d.note ? <Mu style={d.noteBold ? { fontWeight: "700" } : undefined}>{d.note}</Mu> : null}
                  </View>
                }
                value={
                  <View style={{ alignItems: "flex-end", gap: 6 }}>
                    {d.kind === "agreement" ? (
                      d.signed ? (
                        <>
                          <Pill tone="ok">Signed</Pill>
                          {link("PDF", () => openShared(d.code), d.code)}
                        </>
                      ) : (
                        <>
                          {link("PDF", () => openShared(d.code), d.code)}
                          <Button title="Read and sign" variant="primary" small disabled={working === "sign"} onPress={sign} />
                        </>
                      )
                    ) : null}
                    {d.kind === "conduct" ? (
                      <>
                        {d.acknowledged ? <Pill tone="ok">Acknowledged</Pill> : link("Acknowledge", () => acknowledge(d.code), `ack-${d.code}`)}
                        {link("PDF", () => openShared(d.code), d.code)}
                      </>
                    ) : null}
                    {d.kind === "kit" ? link("Open", () => openShared(d.code), d.code) : null}
                    {d.kind === "brochure" ? link("PDF to forward", () => openShared(d.code, true), d.code) : null}
                    {d.kind === "pdf" ? link("PDF", () => openShared(d.code), d.code) : null}
                  </View>
                }
              />
            ))}
            {pager(sp, sharedRows.length, setSharedPage)}
          </Card>
          <Card title="From the desk">
            {deskRows.length === 0 ? (
              <Mu>{q ? "No document from the desk matches your search." : "Quotes, agreements, invoices and flight briefs for your trips show here as soon as the desk produces them."}</Mu>
            ) : null}
            {deskRows.slice((dp - 1) * PAGE, dp * PAGE).map((d, i) => (
              <Row
                key={d.key}
                first={i === 0}
                align="flex-start"
                label={
                  <View>
                    <RefId value={d.ref} size={14} />
                    <Mu>
                      {d.label}
                      {d.title ? ` · ${d.title}` : ""} · {d.updated}
                    </Mu>
                  </View>
                }
                value={<LinkText onPress={() => openPortalDocument("/agent/documents", `${d.label} ${refText(d.ref)}`)}>PDF</LinkText>}
              />
            ))}
            {pager(dp, deskRows.length, setDeskPage)}
          </Card>
        </>
      )}
      <Mu>Downloads carry your name and the date. Please don&apos;t forward the agreement or code of conduct.</Mu>
    </Screen>
  );
}
