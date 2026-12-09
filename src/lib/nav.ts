import { router } from "expo-router";

/**
 * Leaves Server settings: back if there is a screen below it, otherwise to "/", which the
 * root layout's guards send to the right start screen (sign-in, choose password, or Home).
 */
export function leaveServer() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}
