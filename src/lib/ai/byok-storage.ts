"use client";

export interface ByokKeys {
  geminiKey: string;
  falKey: string;
}

const LEGACY_BYOK_STORAGE_KEY = "veo-flow-byok-keys-v1";
const BYOK_STORAGE_PREFIX = "veo-flow-byok-keys-v1:";
const BYOK_DISMISS_PREFIX = "veo-flow-byok-prompt-dismissed:";
export const BYOK_CHANGED_EVENT = "veo-flow-byok-changed";

export const EMPTY_BYOK_KEYS: ByokKeys = {
  geminiKey: "",
  falKey: "",
};

let activeScopeUid: string | null = null;

function resolveStorageKey(uid?: string | null): string {
  const effectiveUid = uid !== undefined ? uid : activeScopeUid;
  const normalized = effectiveUid?.trim();
  return normalized
    ? `${BYOK_STORAGE_PREFIX}uid:${normalized}`
    : `${BYOK_STORAGE_PREFIX}guest`;
}

function notifyByokChanged(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(BYOK_CHANGED_EVENT));
  } catch {
    // Ignore environments without CustomEvent support
  }
}

/**
 * Sets the active signed-in user UID scope for client-side BYOK localStorage.
 */
export function setActiveByokUid(uid: string | null): void {
  const next = uid?.trim() || null;
  if (activeScopeUid === next) return;
  activeScopeUid = next;
  notifyByokChanged();
}

export function getActiveByokUid(): string | null {
  return activeScopeUid;
}

/**
 * Reads user-provided BYOK API keys strictly from browser localStorage,
 * scoped by the active (or provided) Firebase user UID.
 * NEVER sends or persists keys to Firestore, server databases, or IndexedDB.
 */
export function getByokKeys(uid?: string | null): ByokKeys {
  if (typeof window === "undefined") return EMPTY_BYOK_KEYS;
  try {
    const key = resolveStorageKey(uid);
    const raw = window.localStorage.getItem(key);
    if (!raw) return EMPTY_BYOK_KEYS;
    const parsed = JSON.parse(raw) as Partial<ByokKeys>;
    return {
      geminiKey:
        typeof parsed.geminiKey === "string" ? parsed.geminiKey.trim() : "",
      falKey: typeof parsed.falKey === "string" ? parsed.falKey.trim() : "",
    };
  } catch {
    return EMPTY_BYOK_KEYS;
  }
}

export function hasAnyByokKey(uid?: string | null): boolean {
  const keys = getByokKeys(uid);
  return Boolean(keys.geminiKey || keys.falKey);
}

export function saveByokKeys(keys: ByokKeys, uid?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const storageKey = resolveStorageKey(uid);
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        geminiKey: keys.geminiKey.trim(),
        falKey: keys.falKey.trim(),
      })
    );
    notifyByokChanged();
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

/**
 * Clears cached BYOK keys from localStorage for the given (or active) user UID,
 * plus any legacy unscoped key so shared devices remain safe after sign-out.
 */
export function clearByokKeys(uid?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(resolveStorageKey(uid));
    window.localStorage.removeItem(LEGACY_BYOK_STORAGE_KEY);
    notifyByokChanged();
  } catch {
    // Ignore
  }
}

export function isByokPromptDismissed(uid: string): boolean {
  if (typeof window === "undefined" || !uid.trim()) return false;
  try {
    return (
      window.sessionStorage.getItem(`${BYOK_DISMISS_PREFIX}${uid.trim()}`) ===
      "1"
    );
  } catch {
    return false;
  }
}

export function dismissByokPromptForSession(uid: string): void {
  if (typeof window === "undefined" || !uid.trim()) return;
  try {
    window.sessionStorage.setItem(`${BYOK_DISMISS_PREFIX}${uid.trim()}`, "1");
  } catch {
    // Ignore
  }
}

export function clearByokPromptDismissal(uid?: string | null): void {
  if (typeof window === "undefined") return;
  const target = (uid ?? activeScopeUid)?.trim();
  if (!target) return;
  try {
    window.sessionStorage.removeItem(`${BYOK_DISMISS_PREFIX}${target}`);
  } catch {
    // Ignore
  }
}

/**
 * Builds request headers for Next.js AI API routes using user BYOK keys (if set).
 */
export function buildByokHeaders(keys?: ByokKeys): Record<string, string> {
  const active = keys ?? getByokKeys();
  const headers: Record<string, string> = {};
  if (active.geminiKey) {
    headers["x-user-gemini-key"] = active.geminiKey;
  }
  if (active.falKey) {
    headers["x-user-fal-key"] = active.falKey;
  }
  return headers;
}
