import React, { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { api } from "@/lib/api";
import { dayShort, money, plural, refText } from "@/lib/format";
import { isBookedRow, requestStatus, type FilterKey, type RequestRow } from "@/lib/status";
import { useLoad } from "@/lib/useLoad";
import { useTheme } from "@/theme/ThemeProvider";
import { alpha } from "@/theme/tokens";
import { F, type as TY } from "@/theme/typography";
import { Icon } from "@/components/icons";
import { Rise } from "@/components/motion";
import { DeskSourcing, QuoteJourney, RouteCodes } from "@/components/requestCards";
import { ConfirmQuoteButton, UploadSignedSheet } from "@/components/curator";
import { Chip, ChipRow, EmptyState, ErrorBanner, PillButton, Screen, Skeleton, StatusChip } from "@/components/ui";

/** Where a row opens: the request detail (the quote lives there until the contract is signed), or the trip once booked */
const rowHref = (row: RequestRow): string => {
  if (isBookedRow(row)) {
    const m = String(row.action?.href || "").match(/^\/agent\/trips\/([^/?#]+)/);
    if (m) return `/trips/${m[1]}`;
    if (row.tripToken) return `/trips/${encodeURIComponent(row.tripToken)}`;
  }
  if (row.requestId) return `/requests/${encodeURIComponent(row.requestId)}`;
  if (row.deal?.quoteId) return `/quotes/${encodeURIComponent(row.deal.quoteId)}`;
  const m = String(row.action?.href || "").match(/^\/agent\/(quotes|trips|requests)\/([^/?#]+)/);
  return m ? `/${m[1]}/${m[2]}` : "";
};

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "waiting", label: "Waiting" },
  { key: "quoted", label: "Quoted" },
  { key: "confirmed", label: "Accepted" },
  { key: "expired", label: "Expired" }
];

/** 03 Requests and quotes: filters, one card per request with its status, sourcing animation or quote journey. */
export default function Requests() {
  const { p } = useTheme();
  const params = useLocalSearchParams<{ filter?: string }>();
  const { data, error, reload, refreshing, onRefresh } = useLoad<{ rows: RequestRow[]; counts: Record<FilterKey, number> }>(() => api.curator.requests(), []);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [uploading, setUploading] = useState<RequestRow | null>(null);
  useEffect(() => {
    const f = String(params.filter || "") as FilterKey;
    if (FILTERS.some((x) => x.key === f)) setFilter(f);
  }, [params.filter]);

  const rows = useMemo(() => {
    const list = (data?.rows || []).filter((r) => filter === "all" || r.status === filter);
    const t = (v: string | null) => (v ? new Date(v).getTime() || 0 : 0);
    return [...list].sort((a, b) => t(b.createdAt) - t(a.createdAt));
  }, [data, filter]);
  const counts = data?.counts;

  return (
    <Screen tabs topInset gap={16} refreshing={refreshing} onRefresh={onRefresh}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={[TY.title, { color: p.text }]} accessibilityRole="header">
          Requests
        </Text>
        <Pressable
          onPress={() => router.push("/requests/new")}
          accessibilityRole="button"
          accessibilityLabel="New request"
          style={{ height: 40, paddingHorizontal: 14, borderRadius: 14, backgroundColor: alpha(p.gold, 0.14), borderWidth: 1, borderColor: alpha(p.gold, 0.35), justifyContent: "center" }}
        >
          <Text style={{ fontFamily: F.body700, fontSize: 13, color: p.goldText }}>+ New</Text>
        </Pressable>
      </View>
      <ChipRow>
        {FILTERS.map((f) => (
          <Chip key={f.key} label={f.label} on={filter === f.key} count={f.key !== "all" ? counts?.[f.key] : undefined} onPress={() => setFilter(f.key)} />
        ))}
      </ChipRow>

      {error && data ? <ErrorBanner text={error} onRetry={() => reload()} /> : null}
      {!data ? (
        error ? (
          <ErrorBanner text={error} onRetry={() => reload()} />
        ) : (
          <Skeleton rows={3} height={170} />
        )
      ) : rows.length === 0 ? (
        filter === "all" ? <EmptyState text="No requests yet" action="New request" onAction={() => router.push("/requests/new")} /> : <EmptyState text="Nothing here yet" />
      ) : (
        rows.map((row, i) => (
          <Rise key={row.id} index={i}>
            <RequestCard row={row} onUpload={() => setUploading(row)} onChanged={() => reload("silent")} />
          </Rise>
        ))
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

function RequestCard({ row, onUpload, onChanged }: { row: RequestRow; onUpload: () => void; onChanged: () => void }) {
  const { p } = useTheme();
  const st = requestStatus(row);
  const href = rowHref(row);
  const booked = isBookedRow(row);
  const accepted = !booked && row.status === "confirmed";
  const waiting = row.status === "waiting" && !row.deal?.state;
  const thread = String(row.threadKey || row.requestId || "");
  const tokens = row.tokens ?? row.legs;
  const head = booked && row.statusRef ? `${refText(row.ref)} → ${refText(row.statusRef)}` : `${refText(row.ref)}${tokens ? ` · ${plural(tokens, "token")}` : ""}`;
  const versions = row.versions && row.versions.length ? row.versions : row.clientPrice ? [{ v: String(refText(row.ref).match(/-(\d{3})$/)?.[1] || "001"), amount: row.clientPrice }] : [];
  const detail = [row.client, row.flight || (row.flightAt ? dayShort(row.flightAt) : ""), row.passengers ? `${row.passengers} pax` : "", row.category].filter(Boolean).join(" · ");

  const body = (
    <View style={{ padding: 16, gap: 12 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Text style={{ fontFamily: F.mono500, fontSize: 12, color: p.textMuted, flexShrink: 1 }} numberOfLines={1}>
          {head}
        </Text>
        <StatusChip kind={st.kind}>{st.label}</StatusChip>
      </View>
      <RouteCodes
        route={row.route}
        right={row.clientPrice ? <Text style={{ fontFamily: F.mono700, fontSize: 17, color: p.goldText }}>{`${(row.options || 0) > 1 ? "from " : ""}${money(row.clientPrice, row.currency)}`}</Text> : undefined}
      />
      {detail ? (
        <Text style={{ fontFamily: F.body500, fontSize: 12, color: p.textMuted }} numberOfLines={2}>
          {detail}
          {row.expires && row.status === "quoted" ? ` · valid ${row.expires}` : ""}
        </Text>
      ) : null}
      {waiting ? <DeskSourcing /> : null}
      {(booked || accepted || row.status === "quoted") && versions.length > 1 ? <QuoteJourney versions={versions} currency={row.currency} /> : null}
      {booked && href ? (
        <Pressable onPress={() => router.push(href as Href)} accessibilityRole="button" style={{ minHeight: 48, borderRadius: 16, backgroundColor: p.surface2, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
          <Text style={{ fontFamily: F.body700, fontSize: 14, color: p.text }}>Open trip folio</Text>
          <Icon name="arrow" size={16} color={p.text} strokeWidth={2.2} />
        </Pressable>
      ) : null}
      {!booked && (row.canConfirm || row.canUploadSigned || row.deal?.state === "agreement_sent") ? (
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          {row.canConfirm && row.deal?.quoteId ? (
            (row.options || 0) > 1 ? (
              <PillButton title={`Choose 1 of ${row.options} options`} onPress={() => router.push(`/quotes/${encodeURIComponent(row.deal!.quoteId!)}`)} />
            ) : (
              <ConfirmQuoteButton quoteId={row.deal.quoteId} refLabel={refText(row.ref)} onDone={onChanged} small />
            )
          ) : null}
          {row.deal?.state === "agreement_sent" && row.deal.quoteId ? (
            <PillButton title="Open agreement" icon="doc" onPress={() => router.push(`/quotes/${encodeURIComponent(row.deal!.quoteId!)}`)} />
          ) : null}
          {row.canUploadSigned ? <PillButton title="Upload signed agreement" icon="upload" onPress={onUpload} /> : null}
        </View>
      ) : null}
    </View>
  );

  const footer = !booked ? (
    <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: p.border }}>
      {thread ? (
        <Pressable onPress={() => router.push(`/conversation/${encodeURIComponent(thread)}`)} accessibilityRole="button" style={{ flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6 }}>
          <Text style={{ fontFamily: F.body700, fontSize: 13, color: p.gold }}>Message desk</Text>
          {row.unread ? (
            <View style={{ minWidth: 18, height: 18, borderRadius: 9, backgroundColor: p.amber, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}>
              <Text style={{ fontFamily: F.body700, fontSize: 10, color: p.onGold }}>{row.unread}</Text>
            </View>
          ) : null}
        </Pressable>
      ) : null}
      {thread && href ? <View style={{ width: 1, backgroundColor: p.border }} /> : null}
      {href ? (
        <Pressable onPress={() => router.push(href as Href)} accessibilityRole="button" style={{ flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontFamily: F.body600, fontSize: 13, color: p.textMuted }}>{row.status === "quoted" || accepted ? "View quote" : "View details"}</Text>
        </Pressable>
      ) : null}
    </View>
  ) : null;

  if (booked)
    return (
      <LinearGradient colors={[alpha(p.sky, 0.6), alpha(p.text, 0.05)]} locations={[0, 0.5]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, padding: 1 }}>
        <View style={{ borderRadius: 23, backgroundColor: p.surface }}>{body}</View>
      </LinearGradient>
    );
  return (
    <View style={{ borderRadius: 24, backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, overflow: "hidden" }}>
      {body}
      {footer}
    </View>
  );
}
