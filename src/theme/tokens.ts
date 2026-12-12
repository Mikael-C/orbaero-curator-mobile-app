/**
 * OrbAero design tokens (build pack › Design system). Dark and light carry the same keys, so every screen
 * switches theme from one setting. Components read colours through useTheme(), never as literal hex values.
 */

export type Scheme = "dark" | "light";

export interface Palette {
  scheme: Scheme;
  background: string;
  surface: string;
  surface2: string;
  text: string;
  textMuted: string;
  gold: string;
  goldText: string;
  amber: string;
  sky: string;
  green: string;
  /** Red is not in the pack's table; used only for "missing within 48 h" and destructive actions. */
  red: string;
  /** Hairline border on cards: 6 % white (dark) / 8 % navy (light). */
  border: string;
  /** Stronger divider inside cards. */
  divider: string;
  /** Text on gold / gradient buttons. */
  onGold: string;
  /** Hero card gradient (next departure, route card, mark-up card). */
  heroFrom: string;
  heroTo: string;
  /** The page's top glow on Home, Wallet and the referral view. */
  glow: string;
  /** Countdown digit boxes ("near-black"). */
  digitBox: string;
  /** Unselected track of switches and progress. */
  track: string;
  /** Outline for locked / upcoming states. */
  locked: string;
  /** Dimmed backdrop behind sheets. */
  backdrop: string;
  /** Floating tab bar fill (92 % surface). */
  tabBar: string;
  /** Selected chip: text colour background with background-colour text. */
  chipOnBg: string;
  chipOnText: string;
  /** Bubble of the Desk in a conversation. */
  bubbleDesk: string;
}

export const dark: Palette = {
  scheme: "dark",
  background: "#0A1020",
  surface: "#121A2E",
  surface2: "#1A2440",
  text: "#F4F1EA",
  textMuted: "#9AA6BF",
  gold: "#E8B54A",
  goldText: "#F5CB6E",
  amber: "#F28C38",
  sky: "#5CC8FF",
  green: "#4ADE9B",
  red: "#FF6B5E",
  border: "rgba(255,255,255,0.06)",
  divider: "rgba(255,255,255,0.08)",
  onGold: "#1A1206",
  heroFrom: "#16213F",
  heroTo: "#0E1630",
  glow: "#1B2A55",
  digitBox: "#05080F",
  track: "#2A3655",
  locked: "#3A4A72",
  backdrop: "rgba(5,8,15,0.6)",
  tabBar: "rgba(18,26,46,0.92)",
  chipOnBg: "#F4F1EA",
  chipOnText: "#0A1020",
  bubbleDesk: "#121A2E"
};

export const light: Palette = {
  scheme: "light",
  background: "#F6F2EA",
  surface: "#FFFFFF",
  surface2: "#EFE9DF",
  text: "#1E2D44",
  textMuted: "#5D6B84",
  gold: "#C98A1E",
  goldText: "#8E6210",
  amber: "#D2601A",
  sky: "#0E76B8",
  green: "#137F4E",
  red: "#B3261E",
  border: "rgba(30,45,68,0.08)",
  divider: "rgba(30,45,68,0.10)",
  onGold: "#1A1206",
  heroFrom: "#FFFFFF",
  heroTo: "#F3ECDF",
  glow: "#E9DFCB",
  digitBox: "#1E2D44",
  track: "#DCD3C3",
  locked: "#B9B1A2",
  backdrop: "rgba(30,45,68,0.45)",
  tabBar: "rgba(255,255,255,0.92)",
  chipOnBg: "#1E2D44",
  chipOnText: "#F6F2EA",
  bubbleDesk: "#FFFFFF"
};

/** Client-facing brand palette (Folio, scan landing, code screen, wallet pass). */
export const brand = { stone: "#EFE9DF", navy: "#1E2D44", gold: "#B6924F", goldOnNavy: "#E3C27E", paper: "#F4F1EA" };

/** Primary buttons: gold → amber at 135°. */
export const gradientPrimary = (p: Palette) => [p.gold, p.amber] as const;

/** A colour at a given opacity ("#E8B54A", 0.16 → "rgba(232,181,74,0.16)"). */
export function alpha(hex: string, a: number): string {
  const h = hex.replace("#", "");
  if (h.length !== 6) return hex;
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, screen: 20, block: 16 };
export const radius = { card: 20, hero: 24, heroLg: 28, button: 20, input: 16, pill: 12, chip: 19, round: 999 };
/** Content ends this far above the bottom so the floating tab bar never covers it. */
export const TAB_BAR_SPACE = 92;
