import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  computeTourCardPlacement,
  markMicroHintSeen,
  markSpotlightTourCompleted,
  markSpotlightTourSkipped,
  ONBOARDING_STORAGE_KEY,
  readOnboardingState,
  resolveActiveMicroHint,
  shouldAutoLaunchSpotlightTour,
} from "@/lib/onboarding/onboarding-storage";
import { formatTrimSpeedSummaryThai } from "@/lib/video/editor-math";

describe("Phase 5 — Midnight Ice Progressive Disclosure & 3-Layer Onboarding", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("1. onboarding-storage persists completed/skipped/hintsSeen under veoflow_tour_v1 and survives SecurityError", () => {
    expect(shouldAutoLaunchSpotlightTour()).toBe(true);

    markSpotlightTourSkipped();
    expect(shouldAutoLaunchSpotlightTour()).toBe(false);
    expect(readOnboardingState().skipped).toBe(true);
    expect(
      window.localStorage.getItem(ONBOARDING_STORAGE_KEY)
    ).toContain('"skipped":true');

    markSpotlightTourCompleted();
    expect(readOnboardingState().completed).toBe(true);
    expect(readOnboardingState().skipped).toBe(false);

    markMicroHintSeen("transition_seam");
    expect(readOnboardingState().hintsSeen.transition_seam).toBe(true);

    // Simulate private/incognito SecurityError — must never throw
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Blocked", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Blocked", "SecurityError");
    });

    expect(() => readOnboardingState()).not.toThrow();
    expect(() => markSpotlightTourCompleted()).not.toThrow();
    expect(readOnboardingState()).toEqual({
      completed: false,
      skipped: false,
      hintsSeen: {},
    });
  });

  it("2. computeTourCardPlacement places card opposite target half and clamps cleanly inside Portrait 390x844 and Landscape 844x390", () => {
    // Portrait: target in upper half -> card placed below
    const portraitUpper = computeTourCardPlacement({
      targetRect: { top: 48, left: 20, width: 350, height: 180 },
      viewportWidth: 390,
      viewportHeight: 844,
    });
    expect(portraitUpper.placement).toBe("below");
    expect(portraitUpper.top).toBeGreaterThanOrEqual(48 + 180);
    expect(portraitUpper.left).toBeGreaterThanOrEqual(12);
    expect(portraitUpper.left + 316).toBeLessThanOrEqual(390 - 12);

    // Portrait: target in lower half -> card placed above
    const portraitLower = computeTourCardPlacement({
      targetRect: { top: 760, left: 10, width: 370, height: 60 },
      viewportWidth: 390,
      viewportHeight: 844,
    });
    expect(portraitLower.placement).toBe("above");
    expect(portraitLower.top).toBeLessThan(760);

    // Landscape 844x390: target near bottom -> card clamped inside viewport
    const landscapeLower = computeTourCardPlacement({
      targetRect: { top: 280, left: 40, width: 700, height: 90 },
      viewportWidth: 844,
      viewportHeight: 390,
    });
    expect(landscapeLower.placement).toBe("above");
    expect(landscapeLower.top).toBeGreaterThanOrEqual(12);
    expect(landscapeLower.top + 176).toBeLessThanOrEqual(390 - 12);
  });

  it("3. formatTrimSpeedSummaryThai shows conversion arrow strictly when speed !== 1", () => {
    expect(formatTrimSpeedSummaryThai(44.2, 29.5, 1.5)).toContain("→ แสดงจริง");
    expect(formatTrimSpeedSummaryThai(44.2, 44.2, 1)).not.toContain("→");
    expect(formatTrimSpeedSummaryThai(44.2, 44.2, 1)).toBe("ต้นฉบับ 44.2 วิ");
  });

  it("4. resolveActiveMicroHint fires transition_seam and audio_overflow once and respects suppression", () => {
    // 1 shot, no overflow -> null
    expect(
      resolveActiveMicroHint({
        shotCount: 1,
        maxAudioOverflowSec: 0,
        hintsSeen: {},
      })
    ).toBeNull();

    // 2 shots -> fires transition_seam
    const seamHint = resolveActiveMicroHint({
      shotCount: 2,
      maxAudioOverflowSec: 0,
      hintsSeen: {},
    });
    expect(seamHint?.id).toBe("transition_seam");

    // Once transition_seam is seen, overflow fires audio_overflow
    const overflowHint = resolveActiveMicroHint({
      shotCount: 2,
      maxAudioOverflowSec: 12.4,
      hintsSeen: { transition_seam: true },
    });
    expect(overflowHint?.id).toBe("audio_overflow");

    // Once both seen -> null
    expect(
      resolveActiveMicroHint({
        shotCount: 2,
        maxAudioOverflowSec: 12.4,
        hintsSeen: { transition_seam: true, audio_overflow: true },
      })
    ).toBeNull();

    // Suppressed while Spotlight Tour is open -> null
    expect(
      resolveActiveMicroHint({
        shotCount: 3,
        maxAudioOverflowSec: 20,
        hintsSeen: {},
        suppressed: true,
      })
    ).toBeNull();
  });
});
