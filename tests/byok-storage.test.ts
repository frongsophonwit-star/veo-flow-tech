import { describe, it, expect, beforeEach } from "vitest";
import {
  buildByokHeaders,
  clearByokKeys,
  clearByokPromptDismissal,
  dismissByokPromptForSession,
  getByokKeys,
  hasAnyByokKey,
  isByokPromptDismissed,
  saveByokKeys,
  setActiveByokUid,
} from "@/lib/ai/byok-storage";

describe("UID-Scoped Client-Side BYOK Storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    setActiveByokUid(null);
  });

  it("isolates BYOK keys per user UID and guest scope", () => {
    setActiveByokUid("user-alpha");
    saveByokKeys({ geminiKey: "AIza-alpha", falKey: "fal-alpha" });

    expect(getByokKeys()).toEqual({
      geminiKey: "AIza-alpha",
      falKey: "fal-alpha",
    });
    expect(buildByokHeaders()).toEqual({
      "x-user-gemini-key": "AIza-alpha",
      "x-user-fal-key": "fal-alpha",
    });

    // Switch to another user — must not see user-alpha keys
    setActiveByokUid("user-beta");
    expect(hasAnyByokKey()).toBe(false);
    expect(getByokKeys()).toEqual({ geminiKey: "", falKey: "" });
    expect(buildByokHeaders()).toEqual({});

    // Switch to guest — isolated from signed-in users
    setActiveByokUid(null);
    expect(hasAnyByokKey()).toBe(false);
  });

  it("clears the active user's BYOK keys cleanly on sign-out", () => {
    setActiveByokUid("user-alpha");
    saveByokKeys({ geminiKey: "AIza-secret", falKey: "fal-secret" });
    expect(hasAnyByokKey("user-alpha")).toBe(true);

    clearByokKeys("user-alpha");
    setActiveByokUid(null);

    expect(hasAnyByokKey("user-alpha")).toBe(false);
    expect(window.localStorage.getItem("veo-flow-byok-keys-v1:uid:user-alpha")).toBeNull();
  });

  it("remembers BYOK prompt dismissal per user in sessionStorage", () => {
    expect(isByokPromptDismissed("user-alpha")).toBe(false);
    dismissByokPromptForSession("user-alpha");
    expect(isByokPromptDismissed("user-alpha")).toBe(true);
    expect(isByokPromptDismissed("user-beta")).toBe(false);

    clearByokPromptDismissal("user-alpha");
    expect(isByokPromptDismissed("user-alpha")).toBe(false);
  });
});
