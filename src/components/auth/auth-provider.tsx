"use client";

import * as React from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  getCurrentIdToken,
  getFirebaseAuth,
  isFirebaseClientConfigured,
  signInWithGoogle,
  signOutUser,
} from "@/lib/firebase/client";
import {
  resolveExportEntitlements,
  type EditorEntitlements,
  type UserProfileSummary,
} from "@/lib/auth/entitlements";

interface AuthContextValue {
  user: UserProfileSummary | null;
  entitlements: EditorEntitlements;
  loading: boolean;
  isFirebaseConfigured: boolean;
  authError: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  getAuthHeaders: () => Promise<Record<string, string>>;
  deleteAccount: (confirmText: string) => Promise<{ ok: boolean; errorTh?: string }>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<UserProfileSummary | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [configured, setConfigured] = React.useState(false);
  const [authError, setAuthError] = React.useState<string | null>(null);

  const fetchServerProfile = React.useCallback(async (forceRefresh = false) => {
    const token = await getCurrentIdToken(forceRefresh);
    if (!token) {
      setUser(null);
      return;
    }

    try {
      const res = await fetch("/api/auth/me", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setAuthError(
          data.errorTh || "ไม่สามารถยืนยันสิทธิ์บัญชีจากเซิร์ฟเวอร์ได้"
        );
        setUser(null);
        return;
      }
      const profile = (await res.json()) as UserProfileSummary;
      setUser(profile);
      setAuthError(null);
    } catch {
      setAuthError("ไม่สามารถเชื่อมต่อระบบตรวจสอบบัญชีผู้ใช้ได้");
    }
  }, []);

  React.useEffect(() => {
    const isConf = isFirebaseClientConfigured();
    setConfigured(isConf);
    if (!isConf) return;

    const auth = getFirebaseAuth();
    if (!auth) return;

    setLoading(true);
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setLoading(false);
        return;
      }
      void fetchServerProfile(false).finally(() => setLoading(false));
    });

    return () => unsubscribe();
  }, [fetchServerProfile]);

  const signIn = React.useCallback(async () => {
    setAuthError(null);
    setLoading(true);
    try {
      const signedInUser = await signInWithGoogle();
      if (signedInUser) {
        await fetchServerProfile(true);
      }
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถเข้าสู่ระบบด้วย Google ได้"
      );
    } finally {
      setLoading(false);
    }
  }, [fetchServerProfile]);

  const signOut = React.useCallback(async () => {
    setAuthError(null);
    await signOutUser();
    setUser(null);
  }, []);

  const refreshProfile = React.useCallback(async () => {
    await fetchServerProfile(true);
  }, [fetchServerProfile]);

  const getAuthHeaders = React.useCallback(async (): Promise<
    Record<string, string>
  > => {
    const token = await getCurrentIdToken(false);
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  const deleteAccount = React.useCallback(
    async (
      confirmText: string
    ): Promise<{ ok: boolean; errorTh?: string }> => {
      const token = await getCurrentIdToken(true);
      if (!token) {
        return { ok: false, errorTh: "กรุณาเข้าสู่ระบบก่อนลบบัญชี" };
      }
      try {
        const res = await fetch("/api/auth/delete-account", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ confirmText }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return {
            ok: false,
            errorTh: data.errorTh || "ไม่สามารถลบบัญชีได้ในขณะนี้",
          };
        }
        await signOutUser();
        setUser(null);
        return { ok: true };
      } catch {
        return {
          ok: false,
          errorTh: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อลบบัญชีได้",
        };
      }
    },
    []
  );

  const entitlements = React.useMemo(
    () => resolveExportEntitlements(user),
    [user]
  );

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      entitlements,
      loading,
      isFirebaseConfigured: configured,
      authError,
      signIn,
      signOut,
      refreshProfile,
      getAuthHeaders,
      deleteAccount,
    }),
    [
      user,
      entitlements,
      loading,
      configured,
      authError,
      signIn,
      signOut,
      refreshProfile,
      getAuthHeaders,
      deleteAccount,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
