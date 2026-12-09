/**
 * Small key/value store for the session and the server addresses.
 * Phones: the device keychain (expo-secure-store). Web preview: localStorage. Falls back to memory if neither works.
 */
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const memory = new Map<string, string>();

const webStore = () => {
  try {
    return typeof globalThis !== "undefined" && (globalThis as any).localStorage ? ((globalThis as any).localStorage as Storage) : null;
  } catch {
    return null;
  }
};

export async function getItem(key: string): Promise<string | null> {
  try {
    if (Platform.OS === "web") return webStore()?.getItem(key) ?? memory.get(key) ?? null;
    const v = await SecureStore.getItemAsync(key);
    return v ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

export async function setItem(key: string, value: string): Promise<void> {
  memory.set(key, value);
  try {
    if (Platform.OS === "web") webStore()?.setItem(key, value);
    else await SecureStore.setItemAsync(key, value);
  } catch {
    /* kept in memory for this session */
  }
}

export async function removeItem(key: string): Promise<void> {
  memory.delete(key);
  try {
    if (Platform.OS === "web") webStore()?.removeItem(key);
    else await SecureStore.deleteItemAsync(key);
  } catch {
    /* nothing to remove */
  }
}
