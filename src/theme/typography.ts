/**
 * Type (build pack › How to build › Theme): Sora for titles, codes and amounts; Plus Jakarta Sans for body,
 * labels and buttons; JetBrains Mono for references, countdowns and tokens; Cormorant Garamond for client
 * headlines. Custom fonts on Android ignore fontWeight, so each weight is its own family.
 */
import type { TextStyle } from "react-native";
// Only the weights in use, so the app does not carry every weight of each family
import { Sora_500Medium } from "@expo-google-fonts/sora/500Medium";
import { Sora_600SemiBold } from "@expo-google-fonts/sora/600SemiBold";
import { Sora_700Bold } from "@expo-google-fonts/sora/700Bold";
import { PlusJakartaSans_400Regular } from "@expo-google-fonts/plus-jakarta-sans/400Regular";
import { PlusJakartaSans_500Medium } from "@expo-google-fonts/plus-jakarta-sans/500Medium";
import { PlusJakartaSans_600SemiBold } from "@expo-google-fonts/plus-jakarta-sans/600SemiBold";
import { PlusJakartaSans_700Bold } from "@expo-google-fonts/plus-jakarta-sans/700Bold";
import { JetBrainsMono_500Medium } from "@expo-google-fonts/jetbrains-mono/500Medium";
import { JetBrainsMono_700Bold } from "@expo-google-fonts/jetbrains-mono/700Bold";
import { CormorantGaramond_600SemiBold } from "@expo-google-fonts/cormorant-garamond/600SemiBold";

export const FONT_FILES = {
  Sora_500Medium,
  Sora_600SemiBold,
  Sora_700Bold,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  JetBrainsMono_500Medium,
  JetBrainsMono_700Bold,
  CormorantGaramond_600SemiBold
};

export const F = {
  sora500: "Sora_500Medium",
  sora600: "Sora_600SemiBold",
  sora700: "Sora_700Bold",
  body400: "PlusJakartaSans_400Regular",
  body500: "PlusJakartaSans_500Medium",
  body600: "PlusJakartaSans_600SemiBold",
  body700: "PlusJakartaSans_700Bold",
  mono500: "JetBrainsMono_500Medium",
  mono700: "JetBrainsMono_700Bold",
  serif600: "CormorantGaramond_600SemiBold"
};

/** Text styles without colour (colour comes from the theme). */
export const type = {
  display: { fontFamily: F.sora700, fontSize: 40, lineHeight: 44 },
  title: { fontFamily: F.sora700, fontSize: 26, lineHeight: 32 },
  heading: { fontFamily: F.sora600, fontSize: 20, lineHeight: 26 },
  section: { fontFamily: F.sora600, fontSize: 15, lineHeight: 20 },
  body: { fontFamily: F.body500, fontSize: 14, lineHeight: 20 },
  bodyBold: { fontFamily: F.body600, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: F.body500, fontSize: 12, lineHeight: 16 },
  smallBold: { fontFamily: F.body700, fontSize: 12, lineHeight: 16 },
  label: { fontFamily: F.body600, fontSize: 11, lineHeight: 14, letterSpacing: 1.5, textTransform: "uppercase" },
  mono: { fontFamily: F.mono500, fontSize: 12, lineHeight: 16 },
  monoBold: { fontFamily: F.mono700, fontSize: 14, lineHeight: 18 },
  clientDisplay: { fontFamily: F.serif600, fontSize: 32, lineHeight: 34 },
  button: { fontFamily: F.body700, fontSize: 15, lineHeight: 20 }
} satisfies Record<string, TextStyle>;
