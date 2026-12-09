/**
 * App-wide signals, the mobile version of the web portal's window events
 * ("curator-data-changed", "curator-messages-changed", "curator-tokens-changed", …).
 */
export type AppEvent = "data-changed" | "messages-changed" | "tokens-changed" | "notifications-changed" | "session-ended";

type Listener = () => void;
const listeners = new Map<AppEvent, Set<Listener>>();

export function on(event: AppEvent, fn: Listener): () => void {
  let set = listeners.get(event);
  if (!set) {
    set = new Set();
    listeners.set(event, set);
  }
  set.add(fn);
  return () => {
    set?.delete(fn);
  };
}

export function emit(event: AppEvent) {
  const set = listeners.get(event);
  if (!set) return;
  [...set].forEach((fn) => {
    try {
      fn();
    } catch {
      /* one listener failing does not stop the others */
    }
  });
}

/** After any change the user makes, every count and list refreshes once, shortly after (as on the web). */
let timer: ReturnType<typeof setTimeout> | null = null;
export function announceChanged() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    emit("data-changed");
    emit("messages-changed");
    emit("tokens-changed");
    emit("notifications-changed");
  }, 600);
}
