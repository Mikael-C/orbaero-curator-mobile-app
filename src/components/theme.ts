/** Colours and sizes of the web Curator portal (src/app/tokens.css): cream page, white cards, gold accents. */
export const C = {
  ink: "#16202b",
  sub: "#4d5763",
  mute: "#7a838d",
  line: "#e3e6ea",
  bg: "#f6f7f9",
  card: "#ffffff",
  cream: "#fbf8f2",
  nav: "#0f1a26",
  navText: "#d3d8de",
  gold: "#b8913f",
  goldTint: "#f6eedb",
  blue: "#1f4f80",
  blueTint: "#e4edf6",
  green: "#2e6b3f",
  greenTint: "#e3f1e6",
  amber: "#8a5a00",
  amberTint: "#fbf0d9",
  red: "#9b2c25",
  redTint: "#f8e3e1",
  greyTint: "#eef0f2",
  white: "#ffffff"
};

export const R = { radius: 8, card: 12, pill: 999 };

export const FS = { xs: 12, sm: 14, md: 16, lg: 20, xl: 26 };

export type Tone = "ok" | "warn" | "bad" | "inf" | "gr" | "gold";
export const TONE: Record<Tone, { bg: string; fg: string }> = {
  ok: { bg: C.greenTint, fg: C.green },
  warn: { bg: C.amberTint, fg: C.amber },
  bad: { bg: C.redTint, fg: C.red },
  inf: { bg: C.blueTint, fg: C.blue },
  gr: { bg: C.greyTint, fg: C.sub },
  gold: { bg: C.goldTint, fg: C.gold }
};

/** The web portal's Badge tones ("green", "amber", …) mapped to pill tones */
export const toneOf = (t?: string): Tone =>
  (({ green: "ok", amber: "warn", red: "bad", slate: "inf", grey: "gr", ok: "ok", warn: "warn", bad: "bad", inf: "inf", gr: "gr", gold: "gold" } as Record<string, Tone>)[
    String(t || "")
  ] || "gr");
