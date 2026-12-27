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
import {
  BYOK_CHANGED_EVENT,
  clearByokKeys,
  clearByokPromptDismissal,
  hasAnyByokKey,
  isByokPromptDismissed,
  setActiveByokUid,
} from "@/lib/ai/byok-storage";
import { ByokSetupModal } from "./byok-setup-modal";

interface AuthContextValue {
  user: UserProfileSummary | null;
  entitlements: EditorEntitlements;
  loading: boolean;
  isFirebaseConfigured: boolean;
  authError: string | null;
  hasByokKeys: boolean;
  byokModalOpen: boolean;
  openByokModal: () => void;
  closeByokModal: () => void;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  getAuthHeaders: () => Promise<Record<string, string>>;
  deleteAccount: (
    confirmText: string
  ) => Promise<{ ok: boolean; errorTh?: string }>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<UserProfileSummary | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [configured, setConfigured] = React.useState(false);
  const [authError, setAuthError] = React.useState<string | null>(null);
  const [byokModalOpen, setByokModalOpen] = React.useState(false);
  const [hasByokKeys, setHasByokKeys] = React.useState(false);
  const [byokToast, setByokToast] = React.useState<string | null>(null);
  const lastAutoPromptUidRef = React.useRef<string | null>(null);

  const showByokToast = React.useCallback((message: string) => {
    setByokToast(message);
    window.setTimeout(() => {
      setByokToast((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  const syncByokState = React.useCallback((uid: string | null) => {
    setActiveByokUid(uid);
    setHasByokKeys(hasAnyByokKey(uid));
  }, []);

  const fetchServerProfile = React.useCallback(
    async (forceRefresh = false) => {
      const token = await getCurrentIdToken(forceRefresh);
      if (!token) {
        setUser(null);
        syncByokState(null);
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
          syncByokState(null);
          return;
        }
        const profile = (await res.json()) as UserProfileSummary;
        setUser(profile);
        syncByokState(profile.uid);
        setAuthError(null);

        // Auto-open BYOK setup modal for signed-in non-owner users who haven't saved a key
        // and haven't dismissed the prompt in this session.
        if (
          profile.role !== "owner" &&
          !hasAnyByokKey(profile.uid) &&
          !isByokPromptDismissed(profile.uid) &&
          lastAutoPromptUidRef.current !== profile.uid
        ) {
          lastAutoPromptUidRef.current = profile.uid;
          setByokModalOpen(true);
        }
      } catch {
        setAuthError("ไม่สามารถเชื่อมต่อระบบตรวจสอบบัญชีผู้ใช้ได้");
      }
    },
    [syncByokState]
  );

  React.useEffect(() => {
    const syncListener = () => {
      setHasByokKeys(hasAnyByokKey());
    };
    syncListener();
    window.addEventListener(BYOK_CHANGED_EVENT, syncListener);
    return () => window.removeEventListener(BYOK_CHANGED_EVENT, syncListener);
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
        lastAutoPromptUidRef.current = null;
        setUser(null);
        syncByokState(null);
        setLoading(false);
        return;
      }
      void fetchServerProfile(false).finally(() => setLoading(false));
    });

    return () => unsubscribe();
  }, [fetchServerProfile, syncByokState]);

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
    const uid = user?.uid ?? null;
    clearByokKeys(uid);
    clearByokPromptDismissal(uid);
    setActiveByokUid(null);
    lastAutoPromptUidRef.current = null;
    setByokModalOpen(false);
    setHasByokKeys(false);
    await signOutUser();
    setUser(null);
  }, [user?.uid]);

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
        const uid = user?.uid ?? null;
        clearByokKeys(uid);
        clearByokPromptDismissal(uid);
        setActiveByokUid(null);
        lastAutoPromptUidRef.current = null;
        setByokModalOpen(false);
        setHasByokKeys(false);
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
    [user?.uid]
  );

  const openByokModal = React.useCallback(() => setByokModalOpen(true), []);
  const closeByokModal = React.useCallback(() => setByokModalOpen(false), []);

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
      hasByokKeys,
      byokModalOpen,
      openByokModal,
      closeByokModal,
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
      hasByokKeys,
      byokModalOpen,
      openByokModal,
      closeByokModal,
      signIn,
      signOut,
      refreshProfile,
      getAuthHeaders,
      deleteAccount,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <ByokSetupModal
        open={byokModalOpen}
        uid={user?.uid ?? null}
        onClose={closeByokModal}
        onSaved={showByokToast}
      />
      {byokToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-emerald-500/40 bg-[#0B1424]/95 backdrop-blur-md px-4 py-2.5 text-xs font-medium text-emerald-200 shadow-2xl text-center"
        >
          {byokToast}
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
