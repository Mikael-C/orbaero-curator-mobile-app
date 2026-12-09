import React, { useMemo, useState } from "react";
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { api } from "@/lib/api";
import { money, refText, type Ref } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { Actions, Button, Card, H1, LinkText, LoadState, Mu, Pill, RefId, Screen, Segmented, Select, T } from "@/components/ui";
import { ConfirmQuoteButton, MessageDeskLink, UploadSignedSheet } from "@/components/curator";
import { C } from "@/components/theme";

type FilterKey = "all" | "waiting" | "quoted" | "confirmed" | "expired";
type SortKey = "newest" | "oldest" | "flight";

interface Row {
  id: string;
  kind: "request" | "quote" | "trip";
  ref: Ref;
  client: string;
  route: string;
  flight: string;
  flightAt: string | null;
  status: Exclude<FilterKey, "all">;
  statusLabel: string;
  statusRef?: Ref;
  clientPrice: number | null;
  currency: string;
  expires: string | null;
  action: { label: string; href?: string; message?: boolean } | null;
  createdAt: string;
  requestId: string | null;
  threadKey?: string | null;
  unread?: number;
  deal?: { state: string; quoteId?: string; agreementRef?: Ref };
  canConfirm?: boolean;
  canUploadSigned?: boolean;
  options?: number;
}

/** Where a row opens: the request page, the quote or the trip (web: rowHref) */
const rowHref = (row: Row): string => {
  if (row.kind === "request" && row.requestId) return `/requests/${encodeURIComponent(row.requestId)}`;
  const h = row.action?.href || "";
  const m = h.match(/^\/agent\/(quotes|trips|requests)\/([^/?#]+)/);
  if (m) return `/${m[1]}/${m[2]}`;
  return row.requestId ? `/requests/${encodeURIComponent(row.requestId)}` : "";
};

/** Requests and quotes (web: AgentRequestsListView) */
export default function Requests() {
  const { data, error, loading, reload, refreshing, onRefresh } = useLoad<{ rows: Row[]; counts: Record<FilterKey, number> }>(() => api.curator.requests(), []);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [sort, setSort] = useState<SortKey>("newest");
  const [uploading, setUploading] = useState<Row | null>(null);

  const rows = useMemo(() => {
    const list = (data?.rows || []).filter((r) => filter === "all" || r.status === filter);
    const t = (v: string | null) => (v ? new Date(v).getTime() || 0 : 0);
    return [...list].sort((a, b) => (sort === "oldest" ? t(a.createdAt) - t(b.createdAt) : sort === "flight" ? t(a.flightAt) - t(b.flightAt) : t(b.createdAt) - t(a.createdAt)));
  }, [data, filter, sort]);
  const counts = data?.counts;

  const pillOf = (row: Row) => {
    const opts = row.options || 0;
    const state = row.deal?.state || "";
    if (row.status === "confirmed") return <Pill tone="ok">{row.statusLabel || "Booked"}</Pill>;
    if (state === "agreement_sent") return <Pill tone="warn">Agreement ready</Pill>;
    if (state === "signed_uploaded") return <Pill tone="warn">{row.statusLabel || "Signed · desk confirming"}</Pill>;
    if (state === "confirmed" || state === "rechecking") return <Pill tone="warn">{row.statusLabel || "Desk rechecking"}</Pill>;
    if (row.status === "quoted") return <Pill tone="inf">{opts > 1 ? `${opts} options · choose` : row.statusLabel || "Quoted"}</Pill>;
    if (row.status === "expired") return <Pill tone="gr">{row.statusLabel || "Expired"}</Pill>;
    return <Pill tone="gr">{row.statusLabel || "Waiting for quote"}</Pill>;
  };

  const label = (k: FilterKey, l: string) => (counts?.[k] && k !== "all" ? `${l} ${counts[k]}` : l);

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <H1>Requests and quotes</H1>
      </View>
      <Actions style={{ marginBottom: 12 }}>
        <Button title="New request" variant="gold" onPress={() => router.push("/requests/new")} />
      </Actions>
      <Segmented
        wrap={false}
        small
        value={filter}
        onChange={setFilter}
        options={[
          ["all", "All"],
          ["waiting", label("waiting", "Waiting for quote")],
          ["quoted", label("quoted", "Quoted")],
          ["confirmed", label("confirmed", "Booked")],
          ["expired", label("expired", "Expired")]
        ]}
      />
      <Select
        value={sort}
        onChange={(v) => setSort(v as SortKey)}
        options={[
          { label: "Newest first", value: "newest" },
          { label: "Oldest first", value: "oldest" },
          { label: "Flight date", value: "flight" }
        ]}
      />
      {!data ? (
        <LoadState loading={loading} error={error} onRetry={() => reload()} />
      ) : rows.length === 0 ? (
        <Card>
          {filter === "all" ? (
            <T>
              No requests yet. <LinkText onPress={() => router.push("/requests/new")}>Start a new request</LinkText>
            </T>
          ) : (
            <Mu>Nothing here.</Mu>
          )}
        </Card>
      ) : (
        rows.map((row) => {
          const href = rowHref(row);
          return (
            <Card key={row.id}>
              <View style={{ gap: 4 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <T onPress={href ? () => router.push(href as Href) : undefined}>
                    <RefId value={row.ref} />
                  </T>
                  <T bold>{row.clientPrice ? `${(row.options || 0) > 1 ? "from " : ""}${money(row.clientPrice, row.currency, 2)}` : "—"}</T>
                </View>
                <T>{row.client}</T>
                <Mu>{[row.route || "—", row.flight].filter(Boolean).join(" · ")}</Mu>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  {pillOf(row)}
                  {row.expires && row.status === "quoted" ? <Mu>valid {row.expires}</Mu> : null}
                </View>
              </View>
              <Actions style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10 }}>
                {href ? <Button title="Open" small onPress={() => router.push(href as Href)} /> : null}
                {row.canConfirm && row.deal?.quoteId && !((row.options || 0) > 1) ? <ConfirmQuoteButton quoteId={row.deal.quoteId} refLabel={refText(row.ref)} onDone={() => reload("silent")} small /> : null}
                {row.canUploadSigned ? <Button title="Upload signed agreement" variant="gold" small onPress={() => setUploading(row)} /> : null}
                {row.threadKey || row.requestId ? <MessageDeskLink threadKey={String(row.threadKey || row.requestId)} unread={row.unread} /> : null}
              </Actions>
            </Card>
          );
        })
      )}
      <UploadSignedSheet
        visible={Boolean(uploading)}
        target={uploading?.requestId ? { requestId: uploading.requestId } : { quoteId: uploading?.deal?.quoteId }}
        refLabel={uploading ? (uploading.deal?.agreementRef ? refText(uploading.deal.agreementRef) : refText(uploading.ref)) : ""}
        onClose={() => setUploading(null)}
        onDone={() => reload("silent")}
      />
    </Screen>
  );
}
