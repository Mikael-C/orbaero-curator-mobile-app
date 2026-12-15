/**
 * Keeping text fields above the keyboard.
 *
 * Android apps built with this Expo SDK always draw edge to edge, so the window no longer shrinks when the
 * keyboard opens and `KeyboardAvoidingView` on Android does nothing useful. Here the keyboard's position is
 * measured against the screen's own frame: the part of the screen it covers becomes bottom padding, and the
 * field being typed in is scrolled into view. If the window did shrink (older phones, other modes), the overlap
 * measures as zero and nothing is added twice. iOS keeps KeyboardAvoidingView, which works there.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  View,
  type KeyboardEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle
} from "react-native";

type Measurable = { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void };

/* A field that gains focus while the keyboard is already open asks the screen to scroll it into view. */
const focusListeners = new Set<() => void>();
export function announceInputFocus() {
  focusListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* a listener of a closed screen */
    }
  });
}

const keyboardTop = (e: KeyboardEvent) => {
  const c = e?.endCoordinates;
  if (!c) return Dimensions.get("screen").height;
  return c.screenY && c.screenY > 0 ? c.screenY : Dimensions.get("screen").height - (c.height || 0);
};

/** Android: how much of `ref`'s view the keyboard covers (0 when closed, or when the window already shrank). */
export function useKeyboardInset(ref: React.RefObject<any>) {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      const top = keyboardTop(e);
      const node = ref.current as unknown as Measurable | null;
      if (!node || typeof node.measureInWindow !== "function") {
        setInset(Math.round(e?.endCoordinates?.height || 0));
        return;
      }
      node.measureInWindow((_x, y, _w, h) => {
        const over = Math.round(y + h - top);
        setInset(over > 8 ? over : 0);
      });
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => setInset(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [ref]);
  return inset;
}

/**
 * The outer view of a screen or sheet: on iOS a KeyboardAvoidingView, on Android a view that pads its bottom by
 * the part the keyboard covers (so footers and send boxes sit on top of the keyboard).
 */
export function KeyboardSafeView({
  children,
  style,
  iosBehavior = "padding",
  onInset
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  iosBehavior?: "padding" | "height" | "position";
  onInset?: (inset: number) => void;
}) {
  const ref = useRef<any>(null);
  const inset = useKeyboardInset(ref);
  useEffect(() => {
    onInset?.(inset);
  }, [inset, onInset]);
  if (Platform.OS === "ios") {
    return (
      <KeyboardAvoidingView style={style} behavior={iosBehavior}>
        {children}
      </KeyboardAvoidingView>
    );
  }
  return (
    <View ref={ref} style={[style, inset ? { paddingBottom: inset } : null]} collapsable={false}>
      {children}
    </View>
  );
}

type Scrollable = {
  scrollTo?: (o: { x?: number; y?: number; animated?: boolean }) => void;
  getNativeScrollRef?: () => unknown;
} & Measurable;

/**
 * Scrolls the field being typed in above the keyboard. Spread `scrollProps` on the ScrollView and call
 * `ensureVisible()` whenever the keyboard (or the padding under it) changes.
 */
export function useKeepFocusedInputVisible(scrollRef: React.RefObject<any>) {
  const offset = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const run = useCallback(() => {
    const sv = scrollRef.current as Scrollable | null;
    const input = (TextInput.State?.currentlyFocusedInput?.() as unknown as Measurable | null) || null;
    if (!sv || !input || typeof input.measureInWindow !== "function") return;
    const host = ((typeof sv.getNativeScrollRef === "function" ? sv.getNativeScrollRef() : null) || sv) as Measurable;
    if (typeof host.measureInWindow !== "function") return;
    host.measureInWindow((_sx, sy, _sw, sh) => {
      input.measureInWindow!((_ix, iy, _iw, ih) => {
        const visibleTop = sy + 8;
        const visibleBottom = sy + sh - 16;
        let delta = 0;
        if (iy + ih > visibleBottom) delta = iy + ih - visibleBottom;
        else if (iy < visibleTop) delta = iy - visibleTop;
        if (Math.abs(delta) > 2 && typeof sv.scrollTo === "function") sv.scrollTo({ y: Math.max(0, offset.current + delta), animated: true });
      });
    });
  }, [scrollRef]);

  const ensureVisible = useCallback(
    (delay = 90) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(run, delay);
    },
    [run]
  );

  useEffect(() => {
    const evt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const sub = Keyboard.addListener(evt, () => ensureVisible(Platform.OS === "ios" ? 280 : 120));
    const onFocus = () => {
      if (Keyboard.isVisible?.()) ensureVisible(120);
    };
    focusListeners.add(onFocus);
    return () => {
      sub.remove();
      focusListeners.delete(onFocus);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [ensureVisible]);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
  }, []);

  return { ensureVisible, scrollProps: { onScroll, scrollEventThrottle: 16 } };
}
