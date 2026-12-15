/**
 * The aircraft photo on a quote option. Photo addresses come from several places (the desk's upload, the fleet
 * catalogue, the web portal's own images), and some do not load on a phone as they are:
 *   - paths on the web portal ("/images/…") need the portal's address in front,
 *   - "http://" is blocked by Android, so it is asked for over https,
 *   - the fleet catalogue names "thumb.wikimedia.org", which does not exist (Wikimedia serves upload.wikimedia.org),
 *   - Wikimedia refuses apps that send no proper User-Agent.
 * If the photo still cannot be shown, a clean placeholder with the aircraft name takes its place.
 */
import React, { useEffect, useMemo, useState } from "react";
import { Image, Platform, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { getApiUrl, webLink } from "@/lib/config";
import { useTheme } from "@/theme/ThemeProvider";
import { alpha } from "@/theme/tokens";
import { F } from "@/theme/typography";
import { Icon } from "./icons";

const UA = `OrbAeroCurator/1.0 (${Platform.OS}; https://orbaero.com)`;

/** A photo address a phone can load, or "" when there is none. */
export function photoUrl(raw?: string | null): string {
  let u = String(raw || "").trim();
  if (!u || u.startsWith("__") || u === "null" || u === "undefined") return "";
  if (/^data:image\//i.test(u)) return u;
  if (u.startsWith("//")) u = `https:${u}`;
  if (u.startsWith("/")) {
    // A file on the web portal, or one the API serves (uploads)
    const web = webLink(u);
    if (web) u = web;
    else {
      const api = getApiUrl().replace(/\/api$/, "");
      u = api ? `${api}${u}` : "";
    }
  }
  if (!u) return "";
  u = u.replace(/^http:\/\//i, "https://").replace(/^https:\/\/thumb\.wikimedia\.org\//i, "https://upload.wikimedia.org/");
  return /^https:\/\//i.test(u) ? u : "";
}

export function AircraftPhoto({
  uri,
  name,
  height = 150,
  radius = 14,
  style,
  compact
}: {
  uri?: string | null;
  name?: string;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  const { p } = useTheme();
  const src = useMemo(() => photoUrl(uri), [uri]);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const show = Boolean(src) && !failed;
  return (
    <View style={[{ height, borderRadius: radius, overflow: "hidden", backgroundColor: p.surface2, alignItems: "center", justifyContent: "center" }, style]}>
      {show ? (
        <Image
          source={{ uri: src, headers: { "User-Agent": UA } }}
          style={{ width: "100%", height: "100%" }}
          resizeMode="cover"
          onError={() => setFailed(true)}
          accessibilityLabel={name ? `Photo of the ${name}` : "Aircraft photo"}
        />
      ) : (
        <View style={{ alignItems: "center", gap: compact ? 2 : 6, paddingHorizontal: 10 }}>
          <View style={{ width: compact ? 26 : 40, height: compact ? 26 : 40, borderRadius: 20, backgroundColor: alpha(p.gold, 0.14), alignItems: "center", justifyContent: "center" }}>
            <Icon name="plane" size={compact ? 14 : 20} color={p.gold} />
          </View>
          {!compact ? (
            <Text style={{ fontFamily: F.body600, fontSize: 12, color: p.textMuted, textAlign: "center" }} numberOfLines={2}>
              {name ? `${name} · photo follows` : "Photo follows"}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  );
}
