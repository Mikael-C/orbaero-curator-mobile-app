/**
 * The app's colour names, mapped onto the OrbAero theme tokens (src/theme/tokens.ts). Each value is read from
 * the palette being drawn, so every screen follows dark and light. Prefer useTheme() in new code.
 */
import { activePalette } from "@/theme/ThemeProvider";
import { alpha } from "@/theme/tokens";

const p = activePalette;

export const C = {
  get ink() { return p().text; },
  get sub() { return p().textMuted; },
  get mute() { return p().textMuted; },
  get line() { return p().divider; },
  get bg() { return p().surface2; },
  get card() { return p().surface; },
  get cream() { return p().background; },
  get nav() { return p().surface2; },
  get navText() { return p().text; },
  get gold() { return p().gold; },
  get goldText() { return p().goldText; },
  get goldTint() { return alpha(p().gold, 0.16); },
  get blue() { return p().sky; },
  get blueTint() { return alpha(p().sky, 0.15); },
  get green() { return p().green; },
  get greenTint() { return alpha(p().green, 0.14); },
  get amber() { return p().amber; },
  get amberTint() { return alpha(p().amber, 0.15); },
  get red() { return p().red; },
  get redTint() { return alpha(p().red, 0.14); },
  get greyTint() { return p().surface2; },
  get white() { return p().surface; },
  get onGold() { return p().onGold; }
};

export const R = { radius: 14, card: 20, pill: 999 };

export const FS = { xs: 12, sm: 14, md: 16, lg: 20, xl: 26 };

export type Tone = "ok" | "warn" | "bad" | "inf" | "gr" | "gold";
export const TONE: Record<Tone, { bg: string; fg: string }> = {
  get ok() { return { bg: alpha(p().green, 0.14), fg: p().green }; },
  get warn() { return { bg: alpha(p().amber, 0.15), fg: p().amber }; },
  get bad() { return { bg: alpha(p().red, 0.14), fg: p().red }; },
  get inf() { return { bg: alpha(p().sky, 0.15), fg: p().sky }; },
  get gr() { return { bg: p().surface2, fg: p().textMuted }; },
  get gold() { return { bg: alpha(p().gold, 0.15), fg: p().goldText }; }
};

/** The web portal's Badge tones ("green", "amber", …) mapped to pill tones */
export const toneOf = (t?: string): Tone =>
  (({ green: "ok", amber: "warn", red: "bad", slate: "inf", grey: "gr", ok: "ok", warn: "warn", bad: "bad", inf: "inf", gr: "gr", gold: "gold" } as Record<string, Tone>)[
    String(t || "")
  ] || "gr");
