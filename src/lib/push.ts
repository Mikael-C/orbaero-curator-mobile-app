/**
 * Push notifications (Expo notifications). After sign-in the phone's push token is sent to the back end with the
 * Curator; each notification carries a path, and tapping it opens that exact screen on top of Home, so Back lands
 * on Home. Texts never carry passport data or prices (the back end writes them).
 */
import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { router, type Href } from "expo-router";
import { api } from "./api";
import { routeForPath } from "./deeplinks";
import { emit } from "./events";

let handlerSet = false;
export function setupNotificationHandler() {
  if (handlerSet) return;
  handlerSet = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true })
    });
  } catch {
    /* not available in this build */
  }
}

/** Asks for permission (once) and registers the push token with the back end. Never throws. */
export async function registerForPush(): Promise<string | null> {
  try {
    if (Platform.OS === "web" || !Device.isDevice) return null;
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", { name: "OrbAero", importance: Notifications.AndroidImportance.DEFAULT });
    }
    const current = await Notifications.getPermissionsAsync();
    let status = current.status;
    if (status !== "granted" && current.canAskAgain !== false) status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== "granted") return null;
    const projectId = (Constants.expoConfig?.extra as any)?.eas?.projectId || (Constants as any)?.easConfig?.projectId;
    const token = (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
    if (token) await api.curator.registerPushToken(token, Platform.OS).catch(() => undefined);
    return token || null;
  } catch {
    // Expo Go on Android has no remote push; development and store builds do
    return null;
  }
}

/** Opens the screen a notification is about, on top of Home. */
export function openNotification(data: any) {
  const path = String(data?.path || data?.url || data?.link || "");
  const route = routeForPath(path);
  if (!route) return;
  try {
    router.navigate("/");
    if (route !== "/") setTimeout(() => router.push(route as Href), 50);
  } catch {
    /* navigation not ready yet */
  }
}

/** Listens for taps on notifications and refreshes data when one arrives. Returns the clean-up. */
export function listenToNotifications(): () => void {
  const subs: { remove: () => void }[] = [];
  try {
    subs.push(
      Notifications.addNotificationReceivedListener(() => {
        emit("data-changed");
        emit("messages-changed");
        emit("notifications-changed");
      })
    );
    subs.push(Notifications.addNotificationResponseReceivedListener((r) => openNotification(r.notification.request.content.data)));
    Notifications.getLastNotificationResponseAsync()
      .then((r) => {
        if (r) openNotification(r.notification.request.content.data);
      })
      .catch(() => undefined);
  } catch {
    /* not available in this build */
  }
  return () => subs.forEach((s) => s.remove());
}
