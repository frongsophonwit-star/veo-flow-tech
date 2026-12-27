"use client";

import {
  GoogleAuthProvider,
  reauthenticateWithPopup,
  signInWithPopup,
} from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";

export const GOOGLE_DRIVE_FILE_SCOPE =
  "https://www.googleapis.com/auth/drive.file";

export const DRIVE_TOKEN_STORAGE_KEY = "veo-flow-gdrive-token-v1";
export const DRIVE_TOKEN_TTL_MS = 50 * 60 * 1000; // 50 minutes

interface CachedDriveToken {
  accessToken: string;
  expiresAt: number;
}

export function isDriveTokenExpired(
  expiresAt: number,
  nowMs = Date.now()
): boolean {
  if (!Number.isFinite(expiresAt) || expiresAt <= 0) return true;
  return nowMs >= expiresAt;
}

export function cacheDriveAccessToken(
  accessToken: string,
  nowMs = Date.now()
): void {
  if (typeof window === "undefined") return;
  const trimmed = accessToken.trim();
  if (!trimmed) return;
  try {
    const payload: CachedDriveToken = {
      accessToken: trimmed,
      expiresAt: nowMs + DRIVE_TOKEN_TTL_MS,
    };
    window.sessionStorage.setItem(
      DRIVE_TOKEN_STORAGE_KEY,
      JSON.stringify(payload)
    );
  } catch {
    // Ignore private mode / storage quota errors
  }
}

export function clearDriveAccessToken(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(DRIVE_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Returns a valid cached Google Drive OAuth access token from sessionStorage,
 * or clears and returns null if expired.
 */
export function getCachedDriveAccessToken(nowMs = Date.now()): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(DRIVE_TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedDriveToken>;
    if (
      typeof parsed.accessToken !== "string" ||
      !parsed.accessToken.trim() ||
      typeof parsed.expiresAt !== "number" ||
      isDriveTokenExpired(parsed.expiresAt, nowMs)
    ) {
      clearDriveAccessToken();
      return null;
    }
    return parsed.accessToken.trim();
  } catch {
    clearDriveAccessToken();
    return null;
  }
}

/**
 * Requests the narrow `drive.file` OAuth scope strictly on-demand via Firebase Auth popup.
 * NEVER stores the OAuth access token in Firestore or server databases.
 */
export async function requestGoogleDriveAccessToken(
  forcePrompt = false
): Promise<string> {
  if (!forcePrompt) {
    const cached = getCachedDriveAccessToken();
    if (cached) return cached;
  }

  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error(
      "ยังไม่ได้ตั้งค่า Firebase ใน .env.local จึงไม่สามารถเชื่อมต่อ Google Drive ได้"
    );
  }

  const provider = new GoogleAuthProvider();
  provider.addScope(GOOGLE_DRIVE_FILE_SCOPE);
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    const result = auth.currentUser
      ? await reauthenticateWithPopup(auth.currentUser, provider)
      : await signInWithPopup(auth, provider);

    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken?.trim();

    if (!accessToken) {
      throw new Error(
        "ไม่ได้รับสิทธิ์เข้าถึง Google Drive กรุณาลองเชื่อมต่อใหม่อีกครั้ง"
      );
    }

    cacheDriveAccessToken(accessToken);
    return accessToken;
  } catch (err) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code: unknown }).code)
        : "";

    if (
      code === "auth/popup-closed-by-user" ||
      code === "auth/cancelled-popup-request"
    ) {
      throw new Error("ยกเลิกการเชื่อมต่อ Google Drive");
    }

    if (code === "auth/popup-blocked") {
      throw new Error(
        "เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาตป๊อปอัปเพื่อเชื่อมต่อ Google Drive"
      );
    }

    if (err instanceof Error && err.message.includes("Google Drive")) {
      throw err;
    }

    throw new Error(
      "ไม่สามารถเชื่อมต่อ Google Drive ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง"
    );
  }
}
