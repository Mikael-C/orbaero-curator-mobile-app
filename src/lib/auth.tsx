/**
 * Sign-in for the Curator app: email and password against /api/auth/login (same accounts as the web portal),
 * kept in the phone's keychain and checked with the server at start-up.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, clearSession, loadSession, saveSession } from "./api";
import { loadConfig } from "./config";
import { emit, on } from "./events";

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  mustChangePassword: boolean;
}
export interface CuratorMe {
  id: string;
  name: string;
  email: string;
  tokens: number;
  unreadMessages: number;
  unreadRequests: number;
  unreadTrips: number;
  agreementSigned: boolean;
  agreementSignedAt: string | null;
  /** Patron setting (set by admin). Controls the badge, the view switch and the start screen only. */
  isPatron: boolean;
  defaultView: "full" | "referral";
  /** Behind the Patron code (opens the scan landing page). */
  referralCode: string;
  /** Behind the Curator card's verify code (opens the verify page). Never the referral code. */
  verifyCode: string;
  patronFeePct: number | null;
  phone: string;
}

type Status = "loading" | "signedOut" | "signedIn";

interface AuthValue {
  status: Status;
  user: User | null;
  me: CuratorMe | null;
  notice: string;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshMe: () => Promise<void>;
  passwordChanged: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

const toUser = (u: any): User => ({
  id: String(u?.id || u?._id || ""),
  name: String(u?.name || ""),
  email: String(u?.email || ""),
  role: String(u?.role || ""),
  mustChangePassword: Boolean(u?.mustChangePassword)
});

const NOT_CURATOR = "This app is for Curators. Desk and admin accounts sign in on the web portal.";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [me, setMe] = useState<CuratorMe | null>(null);
  const [notice, setNotice] = useState("");

  const refreshMe = useCallback(async () => {
    try {
      const res = await api.curator.me();
      const d = res?.data || {};
      // Until the back end sends isPatron, Founding accounts (the old tier) are the Patrons.
      const patron = typeof d.isPatron === "boolean" ? d.isPatron : /^(founding|patron)$/i.test(String(d.tier || ""));
      setMe({
        id: String(d.id || d._id || d.curatorId || ""),
        name: d.name || "",
        email: d.email || "",
        tokens: Number(d.tokens) || 0,
        unreadMessages: Number(d.unreadMessages) || 0,
        unreadRequests: Number(d.unreadRequests) || 0,
        unreadTrips: Number(d.unreadTrips) || 0,
        agreementSigned: d.agreementSigned !== false,
        agreementSignedAt: d.agreementSignedAt || null,
        isPatron: patron,
        defaultView: patron && d.defaultView === "referral" ? "referral" : "full",
        referralCode: String(d.referralCode || d.code || ""),
        verifyCode: String(d.verifyCode || d.curatorCode || ""),
        patronFeePct: d.patronFeePct === undefined || d.patronFeePct === null ? null : Number(d.patronFeePct),
        phone: String(d.phone || d.whatsapp || "")
      });
    } catch {
      /* the counts stay as they were; the next refresh tries again */
    }
  }, []);

  // Start-up: saved addresses and session, checked with the server
  useEffect(() => {
    let alive = true;
    (async () => {
      await loadConfig();
      const has = await loadSession();
      if (!has) {
        if (alive) setStatus("signedOut");
        return;
      }
      try {
        const res = await api.auth.me();
        const u = toUser(res?.data);
        if (!alive) return;
        if (u.role !== "agent") {
          await clearSession();
          setNotice(NOT_CURATOR);
          setStatus("signedOut");
          return;
        }
        setUser(u);
        setStatus("signedIn");
      } catch (err: any) {
        if (!alive) return;
        // Offline at start-up: keep the session and let the screens retry; a refused session signs out
        if (err?.status === 401 || err?.code === "SESSION_ENDED") {
          await clearSession();
          setStatus("signedOut");
        } else {
          setUser({ id: "", name: "", email: "", role: "agent", mustChangePassword: false });
          setStatus("signedIn");
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // The counts in the tab bar: on sign-in, after changes, and every minute
  useEffect(() => {
    if (status !== "signedIn") return;
    refreshMe();
    const offs = [on("tokens-changed", refreshMe), on("messages-changed", refreshMe), on("data-changed", refreshMe)];
    const t = setInterval(refreshMe, 60000);
    return () => {
      offs.forEach((off) => off());
      clearInterval(t);
    };
  }, [status, refreshMe]);

  useEffect(
    () =>
      on("session-ended", () => {
        setUser(null);
        setMe(null);
        setNotice("Your session has ended. Please sign in again.");
        setStatus("signedOut");
      }),
    []
  );

  const signIn = useCallback(async (email: string, password: string) => {
    setNotice("");
    const res = await api.auth.login(email.trim().toLowerCase(), password);
    const d = res?.data;
    const token = d?.accessToken || d?.token;
    if (!token) throw new Error("The server did not sign you in. Try again.");
    const u = toUser(d.user);
    if (u.role !== "agent") {
      throw new Error(NOT_CURATOR);
    }
    await saveSession({ accessToken: token, refreshToken: d.refreshToken });
    setUser(u);
    setStatus("signedIn");
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.auth.logout();
    } catch {
      /* signed out on the phone anyway */
    }
    await clearSession();
    setUser(null);
    setMe(null);
    setStatus("signedOut");
  }, []);

  const passwordChanged = useCallback(() => {
    setUser((u) => (u ? { ...u, mustChangePassword: false } : u));
    emit("data-changed");
  }, []);

  const value = useMemo(() => ({ status, user, me, notice, signIn, signOut, refreshMe, passwordChanged }), [status, user, me, notice, signIn, signOut, refreshMe, passwordChanged]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const v = useContext(AuthContext);
  if (!v) throw new Error("useAuth must be used inside AuthProvider");
  return v;
}

export { saveSession };
