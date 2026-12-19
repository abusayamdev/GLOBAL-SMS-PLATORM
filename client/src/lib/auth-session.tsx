"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { authClient } from "@/lib/auth-client";
import { isSessionExpired } from "@/lib/auth-route-policy";
import {
  fetchServerSession,
  type ServerSession,
  type ServerSessionResult,
} from "@/lib/server-session";

const AUTH_CHANGE_STORAGE_KEY = "global-sms:auth-change";

type AuthState =
  | { status: "loading" }
  | { status: "authenticated"; session: ServerSession }
  | { status: "unauthenticated" }
  | { status: "blocked" }
  | { status: "forbidden" }
  | { status: "error" };

export type SignOutResult = { ok: true } | { ok: false; error: string };

type AuthSessionContextValue = {
  status: AuthState["status"];
  session: ServerSession | null;
  refresh: () => Promise<ServerSessionResult>;
  signOut: () => Promise<SignOutResult>;
};

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

function stateFromServerResult(result: ServerSessionResult): AuthState {
  switch (result.status) {
    case "authenticated":
      return isSessionExpired(result.session.expiresAt)
        ? { status: "unauthenticated" }
        : { status: "authenticated", session: result.session };
    case "unauthenticated":
      return { status: "unauthenticated" };
    case "blocked":
      return { status: "blocked" };
    case "forbidden":
      return { status: "forbidden" };
    default:
      return { status: "error" };
  }
}

function broadcastAuthChange() {
  try {
    window.localStorage.setItem(
      AUTH_CHANGE_STORAGE_KEY,
      `${Date.now()}-${Math.random()}`
    );
  } catch {
    // Storage can be unavailable (private mode); local state still updates.
  }
}

export function AuthSessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });
  const requestEpochRef = useRef(0);

  const refresh = useCallback(async (): Promise<ServerSessionResult> => {
    const epoch = ++requestEpochRef.current;
    const result = await fetchServerSession();
    if (epoch !== requestEpochRef.current) return result;
    setState((previous) => {
      // Keep an already-verified session visible when a background refresh
      // (window focus/visibility) fails because the API or database is briefly
      // unavailable. Explicit unauthenticated/blocked/forbidden responses still
      // replace the state immediately, and API calls remain backend-protected.
      if (result.status === "error" && previous.status === "authenticated") {
        return previous;
      }
      return stateFromServerResult(result);
    });
    return result;
  }, []);

  const signOut = useCallback(async (): Promise<SignOutResult> => {
    // Invalidate any in-flight session refresh so a stale authenticated
    // response cannot restore the profile after sign-out succeeds.
    requestEpochRef.current += 1;
    try {
      const result = await authClient.signOut();
      if (result?.error) {
        return {
          ok: false,
          error: "Unable to sign out right now. Please try again.",
        };
      }
      requestEpochRef.current += 1;
      setState({ status: "unauthenticated" });
      broadcastAuthChange();
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: "Unable to sign out right now. Please try again.",
      };
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    function handleFocus() {
      void refresh();
    }
    function handleVisibilityChange() {
      if (document.visibilityState === "visible") void refresh();
    }
    function handleStorage(event: StorageEvent) {
      if (event.key === AUTH_CHANGE_STORAGE_KEY) void refresh();
    }

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, [refresh]);

  useEffect(() => {
    if (state.status !== "authenticated") return;
    const expiresAtMs = new Date(state.session.expiresAt).getTime();
    if (!Number.isFinite(expiresAtMs)) {
      void refresh();
      return;
    }
    const delay = expiresAtMs - Date.now();
    if (delay <= 0) {
      void refresh();
      return;
    }
    const timeout = window.setTimeout(
      () => {
        void refresh();
      },
      Math.min(delay + 1000, 2_147_483_647)
    );
    return () => window.clearTimeout(timeout);
  }, [refresh, state]);

  const value = useMemo<AuthSessionContextValue>(
    () => ({
      status: state.status,
      session: state.status === "authenticated" ? state.session : null,
      refresh,
      signOut,
    }),
    [refresh, signOut, state]
  );

  return (
    <AuthSessionContext.Provider value={value}>
      {children}
    </AuthSessionContext.Provider>
  );
}

export function useAuthSession(): AuthSessionContextValue {
  const value = useContext(AuthSessionContext);
  if (!value) {
    throw new Error(
      "useAuthSession must be used within an AuthSessionProvider"
    );
  }
  return value;
}
