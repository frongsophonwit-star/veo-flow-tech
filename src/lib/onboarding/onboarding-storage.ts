export const ONBOARDING_STORAGE_KEY = "veoflow_tour_v1";

export type OnboardingHintId = "transition_seam" | "audio_overflow";

export interface OnboardingState {
  completed: boolean;
  skipped: boolean;
  hintsSeen: Record<string, boolean>;
}

export const DEFAULT_ONBOARDING_STATE: OnboardingState = {
  completed: false,
  skipped: false,
  hintsSeen: {},
};

/**
 * Safely reads `veoflow_tour_v1` from localStorage without ever throwing
 * in private/incognito browsers or restricted sandboxes.
 */
export function readOnboardingState(): OnboardingState {
  if (typeof window === "undefined") return { ...DEFAULT_ONBOARDING_STATE, hintsSeen: {} };
  try {
    const raw = window.localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ONBOARDING_STATE, hintsSeen: {} };
    const parsed = JSON.parse(raw) as Partial<OnboardingState>;
    return {
      completed: Boolean(parsed.completed),
      skipped: Boolean(parsed.skipped),
      hintsSeen:
        parsed.hintsSeen && typeof parsed.hintsSeen === "object"
          ? { ...parsed.hintsSeen }
          : {},
    };
  } catch {
    return { ...DEFAULT_ONBOARDING_STATE, hintsSeen: {} };
  }
}

export function writeOnboardingState(next: OnboardingState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore SecurityError / QuotaExceededError cleanly
  }
}

export function shouldAutoLaunchSpotlightTour(): boolean {
  const state = readOnboardingState();
  return !state.completed && !state.skipped;
}

export function markSpotlightTourCompleted(): OnboardingState {
  const current = readOnboardingState();
  const next: OnboardingState = {
    ...current,
    completed: true,
    skipped: false,
  };
  writeOnboardingState(next);
  return next;
}

export function markSpotlightTourSkipped(): OnboardingState {
  const current = readOnboardingState();
  const next: OnboardingState = {
    ...current,
    skipped: true,
  };
  writeOnboardingState(next);
  return next;
}

export function markMicroHintSeen(hintId: OnboardingHintId): OnboardingState {
  const current = readOnboardingState();
  const next: OnboardingState = {
    ...current,
    hintsSeen: {
      ...current.hintsSeen,
      [hintId]: true,
    },
  };
  writeOnboardingState(next);
  return next;
}

export interface TourRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface TourCardPlacement {
  top: number;
  left: number;
  placement: "below" | "above" | "center";
}

/**
 * Places the Spotlight Tour card on the opposite vertical half away from the
 * highlighted target, clamped cleanly within viewport bounds (both Portrait & Landscape).
 */
export function computeTourCardPlacement(params: {
  targetRect: TourRect | null;
  viewportWidth: number;
  viewportHeight: number;
  cardWidth?: number;
  cardHeight?: number;
  margin?: number;
}): TourCardPlacement {
  const vw = Math.max(280, params.viewportWidth);
  const vh = Math.max(240, params.viewportHeight);
  const margin = params.margin ?? 12;
  const cw = Math.min(params.cardWidth ?? 316, vw - margin * 2);
  const ch = Math.min(params.cardHeight ?? 176, vh - margin * 2);

  if (!params.targetRect) {
    return {
      top: Math.max(margin, Math.round((vh - ch) / 2)),
      left: Math.max(margin, Math.round((vw - cw) / 2)),
      placement: "center",
    };
  }

  const target = params.targetRect;
  const targetCenterY = target.top + target.height / 2;
  const targetCenterX = target.left + target.width / 2;
  const inUpperHalf = targetCenterY < vh / 2;

  const preferredTop = inUpperHalf
    ? target.top + target.height + 14
    : target.top - ch - 14;
  const top = Math.max(margin, Math.min(vh - ch - margin, Math.round(preferredTop)));
  const left = Math.max(
    margin,
    Math.min(vw - cw - margin, Math.round(targetCenterX - cw / 2))
  );

  return {
    top,
    left,
    placement: inUpperHalf ? "below" : "above",
  };
}

export interface ActiveMicroHint {
  id: OnboardingHintId;
  messageThai: string;
}

/**
 * Pure one-time contextual micro-hint resolver:
 * - Suppressed when tour or blocking sheet is open
 * - Fires `transition_seam` once when `shotCount >= 2`
 * - Fires `audio_overflow` once when `maxAudioOverflowSec > 0`
 */
export function resolveActiveMicroHint(params: {
  shotCount: number;
  maxAudioOverflowSec: number;
  hintsSeen: Record<string, boolean>;
  suppressed?: boolean;
}): ActiveMicroHint | null {
  if (params.suppressed) return null;

  if (params.shotCount >= 2 && !params.hintsSeen.transition_seam) {
    return {
      id: "transition_seam",
      messageThai: "แตะ ⋈ ระหว่างคลิปเพื่อใส่ฉากเชื่อม",
    };
  }

  if (params.maxAudioOverflowSec > 0 && !params.hintsSeen.audio_overflow) {
    return {
      id: "audio_overflow",
      messageThai: "แตะ ตัดพอดีคลิป เพื่อหั่นเสียงพร้อมเฟดจบอัตโนมัติ",
    };
  }

  return null;
}
