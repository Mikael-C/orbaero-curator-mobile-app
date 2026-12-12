/** Settings kept on the phone: Face ID / fingerprint unlock and the Patron's start view. */
import { getItem, setItem } from "./storage";

const BIO = "orbaero_biometric_unlock";
const VIEW = "orbaero_default_view";

export async function getBiometricPref(): Promise<boolean | null> {
  const v = await getItem(BIO);
  return v === "1" ? true : v === "0" ? false : null;
}
export const setBiometricPref = (on: boolean) => setItem(BIO, on ? "1" : "0");

/** Patrons only: where the app opens ("full" or "referral"). Falls back to the account's defaultView. */
export async function getDefaultView(): Promise<"full" | "referral" | null> {
  const v = await getItem(VIEW);
  return v === "full" || v === "referral" ? v : null;
}
export const setDefaultView = (v: "full" | "referral") => setItem(VIEW, v);
