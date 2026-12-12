/** Line icons drawn as in the design canvas (24 × 24 view box). */
import React from "react";
import Svg, { Circle, Path, Rect } from "react-native-svg";

export type IconName =
  | "home"
  | "requests"
  | "trips"
  | "inbox"
  | "plane"
  | "bell"
  | "token"
  | "plus"
  | "chart"
  | "clients"
  | "card"
  | "passport"
  | "payment"
  | "back"
  | "close"
  | "swap"
  | "arrow"
  | "search"
  | "message"
  | "radar"
  | "bag"
  | "doc"
  | "share"
  | "lock"
  | "send"
  | "alert"
  | "qr"
  | "check"
  | "chevron"
  | "camera"
  | "upload"
  | "settings"
  | "moon"
  | "copy"
  | "mail"
  | "more";

const PLANE = "M22 12l-8-2-5-7h-2l2 7-6 1-1-2h-1.5l.8 3-.8 3H2l1-2 6 1-2 7h2l5-7 8-2z";

export function Icon({ name, size = 22, color, strokeWidth = 1.8 }: { name: IconName; size?: number; color: string; strokeWidth?: number }) {
  const sp = { fill: "none", stroke: color, strokeWidth, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  let body: React.ReactNode = null;
  switch (name) {
    case "home":
      body = <Path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" {...sp} />;
      break;
    case "requests":
      body = (
        <>
          <Path d="M5 4h10l4 4v12H5z" {...sp} />
          <Path d="M9 12h6M9 16h4" {...sp} />
        </>
      );
      break;
    case "trips":
      body = (
        <>
          <Path d="M4 8h16v10H4z" {...sp} />
          <Path d="M9 8V5h6v3M4 12h16" {...sp} />
        </>
      );
      break;
    case "inbox":
    case "message":
      body = <Path d="M4 5h16v11H9l-5 4z" {...sp} />;
      break;
    case "plane":
      body = <Path d={PLANE} fill={color} />;
      break;
    case "bell":
      body = (
        <>
          <Path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" {...sp} />
          <Path d="M10 20a2 2 0 0 0 4 0" {...sp} />
        </>
      );
      break;
    case "token":
      body = (
        <>
          <Circle cx={12} cy={12} r={9} {...sp} />
          <Path d="M12 7v10M9 9.5h4.5a2 2 0 0 1 0 4H9" {...sp} />
        </>
      );
      break;
    case "plus":
      body = <Path d="M12 5v14M5 12h14" {...sp} />;
      break;
    case "chart":
      body = <Path d="M4 19h16M7 15l3-4 3 2 4-6" {...sp} />;
      break;
    case "clients":
      body = (
        <>
          <Circle cx={9} cy={8} r={3.5} {...sp} />
          <Path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 7M21 20c0-2.6-1.6-4.8-4-5.6" {...sp} />
        </>
      );
      break;
    case "card":
      body = (
        <>
          <Rect x={3} y={5} width={18} height={14} rx={3} {...sp} />
          <Path d="M7 10h3M7 14h6" {...sp} />
          <Path d="M15 9.5a2.5 2.5 0 1 1 0 5" {...sp} />
        </>
      );
      break;
    case "passport":
      body = (
        <>
          <Rect x={5} y={3} width={14} height={18} rx={2} {...sp} />
          <Circle cx={12} cy={10} r={3} {...sp} />
          <Path d="M8.5 17h7" {...sp} />
        </>
      );
      break;
    case "payment":
      body = (
        <>
          <Rect x={3} y={6} width={18} height={13} rx={2} {...sp} />
          <Path d="M3 10h18M7 15h4" {...sp} />
        </>
      );
      break;
    case "back":
      body = <Path d="M15 5l-7 7 7 7" {...sp} />;
      break;
    case "chevron":
      body = <Path d="M9 5l7 7-7 7" {...sp} />;
      break;
    case "close":
      body = <Path d="M6 6l12 12M18 6L6 18" {...sp} />;
      break;
    case "swap":
      body = <Path d="M7 7h12l-3-3M17 17H5l3 3" {...sp} />;
      break;
    case "arrow":
      body = <Path d="M5 12h14M13 6l6 6-6 6" {...sp} />;
      break;
    case "search":
      body = (
        <>
          <Circle cx={11} cy={11} r={7} {...sp} />
          <Path d="M20 20l-4-4" {...sp} />
        </>
      );
      break;
    case "radar":
      body = (
        <>
          <Circle cx={12} cy={12} r={3} {...sp} />
          <Path d="M12 3v3M12 18v3M3 12h3M18 12h3" {...sp} />
        </>
      );
      break;
    case "bag":
      body = (
        <>
          <Rect x={6} y={7} width={12} height={13} rx={2} {...sp} />
          <Path d="M9 7V4h6v3M9 20v1M15 20v1" {...sp} />
        </>
      );
      break;
    case "doc":
      body = (
        <>
          <Path d="M6 3h9l4 4v14H6z" {...sp} />
          <Path d="M9 12h7M9 16h5" {...sp} />
        </>
      );
      break;
    case "share":
      body = <Path d="M4 12v7h16v-7M12 3v12M7 8l5-5 5 5" {...sp} />;
      break;
    case "lock":
      body = (
        <>
          <Rect x={5} y={11} width={14} height={9} rx={2} {...sp} />
          <Path d="M8 11V8a4 4 0 0 1 8 0v3" {...sp} />
        </>
      );
      break;
    case "send":
      body = <Path d="M4 12l16-8-6 16-2-7z" {...sp} />;
      break;
    case "alert":
      body = (
        <>
          <Circle cx={12} cy={12} r={9} {...sp} />
          <Path d="M12 7v6M12 16h.01" {...sp} />
        </>
      );
      break;
    case "qr":
      body = (
        <>
          <Path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" {...sp} />
          <Path d="M14 14h2v2h-2zM18 14h2M14 18h2v2M18 18h2v2h-2" {...sp} />
        </>
      );
      break;
    case "check":
      body = <Path d="M5 12l5 5 9-10" {...sp} />;
      break;
    case "camera":
      body = (
        <>
          <Path d="M4 8h3l2-3h6l2 3h3v11H4z" {...sp} />
          <Circle cx={12} cy={13} r={3.5} {...sp} />
        </>
      );
      break;
    case "upload":
      body = <Path d="M12 16V4M7 9l5-5 5 5M4 20h16" {...sp} />;
      break;
    case "settings":
      body = (
        <>
          <Circle cx={12} cy={12} r={3} {...sp} />
          <Path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" {...sp} />
        </>
      );
      break;
    case "moon":
      body = <Path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" {...sp} />;
      break;
    case "copy":
      body = (
        <>
          <Rect x={8} y={8} width={12} height={12} rx={2} {...sp} />
          <Path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" {...sp} />
        </>
      );
      break;
    case "mail":
      body = (
        <>
          <Rect x={3} y={5} width={18} height={14} rx={2} {...sp} />
          <Path d="M3 7l9 6 9-6" {...sp} />
        </>
      );
      break;
    case "more":
      body = (
        <>
          <Circle cx={6} cy={12} r={1.5} fill={color} />
          <Circle cx={12} cy={12} r={1.5} fill={color} />
          <Circle cx={18} cy={12} r={1.5} fill={color} />
        </>
      );
      break;
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {body}
    </Svg>
  );
}

export const PLANE_PATH = PLANE;
