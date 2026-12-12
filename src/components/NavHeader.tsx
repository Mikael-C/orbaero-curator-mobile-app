/** The navigator's header in the canvas style: safe area, a 44 px round back button and the title in Sora. */
import React from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/theme/ThemeProvider";
import { ScreenHeader } from "./ui";

export function NavHeader({ options, back, close, onBack, noBack }: { options: any; back?: { title?: string } | undefined; close?: boolean; onBack?: () => void; noBack?: boolean }) {
  const { p } = useTheme();
  const insets = useSafeAreaInsets();
  const title = typeof options?.title === "string" ? options.title : "";
  const right = typeof options?.headerRight === "function" ? options.headerRight({}) : null;
  return (
    <View style={{ backgroundColor: p.background, paddingTop: insets.top + 10, paddingHorizontal: 20 }}>
      <ScreenHeader
        title={title}
        close={close}
        onBack={noBack ? null : onBack || (back || router.canGoBack() ? () => router.back() : () => router.replace("/"))}
        right={right}
      />
    </View>
  );
}
