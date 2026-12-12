/**
 * Requests written offline: the draft is kept and sent when the phone is back online (build pack › States).
 * One pending request at a time; it is retried when the app comes to the front and every minute while open.
 */
import { AppState } from "react-native";
import { api, ApiError } from "./api";
import { emit } from "./events";
import { getItem, removeItem, setItem } from "./storage";

const PENDING = "orbaero_request_outbox";
const DRAFT = "orbaero_request_draft";

export async function saveDraft(draft: unknown) {
  await setItem(DRAFT, JSON.stringify(draft));
}
export async function loadDraft<T>(): Promise<T | null> {
  try {
    const v = await getItem(DRAFT);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}
export const clearDraft = () => removeItem(DRAFT);

export async function queueRequest(payload: unknown) {
  await setItem(PENDING, JSON.stringify({ payload, at: Date.now() }));
}
export async function hasQueued() {
  return Boolean(await getItem(PENDING));
}

let sending = false;
/** Tries to send the queued request; resolves with its number when sent. */
export async function flushOutbox(onSent?: (requestNumber: string) => void): Promise<void> {
  if (sending) return;
  const raw = await getItem(PENDING);
  if (!raw) return;
  sending = true;
  try {
    const { payload } = JSON.parse(raw);
    const res = await api.curator.createRequest(payload);
    await removeItem(PENDING);
    await clearDraft();
    emit("tokens-changed");
    emit("data-changed");
    onSent?.(String(res?.data?.requestNumber || ""));
  } catch (err) {
    // Still offline: keep it. Refused by the server (e.g. no tokens): drop it and keep the draft for editing.
    if (err instanceof ApiError && err.status !== 0) await removeItem(PENDING);
  } finally {
    sending = false;
  }
}

/** Starts retrying in the background; returns the clean-up. */
export function startOutbox(onSent: (requestNumber: string) => void): () => void {
  flushOutbox(onSent);
  const t = setInterval(() => flushOutbox(onSent), 60000);
  const sub = AppState.addEventListener("change", (s) => s === "active" && flushOutbox(onSent));
  return () => {
    clearInterval(t);
    sub.remove();
  };
}
