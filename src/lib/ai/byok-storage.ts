"use client";

export interface ByokKeys {
  geminiKey: string;
  falKey: string;
}

const BYOK_STORAGE_KEY = "veo-flow-byok-keys-v1";

export const EMPTY_BYOK_KEYS: ByokKeys = {
  geminiKey: "",
  falKey: "",
};

/**
 * Reads user-provided BYOK API keys strictly from browser localStorage.
 * NEVER sends or persists keys to server storage or IndexedDB.
 */
export function getByokKeys(): ByokKeys {
  if (typeof window === "undefined") return EMPTY_BYOK_KEYS;
  try {
    const raw = window.localStorage.getItem(BYOK_STORAGE_KEY);
    if (!raw) return EMPTY_BYOK_KEYS;
    const parsed = JSON.parse(raw) as Partial<ByokKeys>;
    return {
      geminiKey: typeof parsed.geminiKey === "string" ? parsed.geminiKey.trim() : "",
      falKey: typeof parsed.falKey === "string" ? parsed.falKey.trim() : "",
    };
  } catch {
    return EMPTY_BYOK_KEYS;
  }
}

export function saveByokKeys(keys: ByokKeys): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      BYOK_STORAGE_KEY,
      JSON.stringify({
        geminiKey: keys.geminiKey.trim(),
        falKey: keys.falKey.trim(),
      })
    );
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

export function clearByokKeys(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(BYOK_STORAGE_KEY);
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
