"use client";

import type {
  AspectRatio,
  DurationOption,
  StudioMode,
  VisualStylePreset,
} from "@/types/studio";
import type { CameraMovementType } from "@/types/motion";

export const STUDIO_DRAFT_KEY = "veo-flow-studio-draft-v1";

export interface StudioDraftPayload {
  promptText: string;
  enhancedPromptEn: string;
  negativePromptEn: string;
  mode: StudioMode;
  aspectRatio: AspectRatio;
  durationSeconds: DurationOption;
  resolution: "480P" | "768P" | "1080P";
  stylePreset: VisualStylePreset;
  cameraMovement: CameraMovementType;
  generateAudio: boolean;
  updatedAt: number;
}

/**
 * Sanitizes stored draft prompt text so a stray placeholder "-" is never
 * treated as a real prompt and empty strings ("") are always preserved cleanly.
 */
export function sanitizeStudioPromptText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  if (raw.trim() === "-") return "";
  return raw;
}

export function loadStudioDraft(): {
  hasSavedDraft: boolean;
  promptText: string;
} {
  if (typeof window === "undefined") {
    return { hasSavedDraft: false, promptText: "" };
  }
  try {
    const raw = window.localStorage.getItem(STUDIO_DRAFT_KEY);
    if (!raw) return { hasSavedDraft: false, promptText: "" };
    const parsed = JSON.parse(raw) as Partial<StudioDraftPayload>;
    if (typeof parsed.promptText === "string") {
      return {
        hasSavedDraft: true,
        promptText: sanitizeStudioPromptText(parsed.promptText),
      };
    }
    return { hasSavedDraft: false, promptText: "" };
  } catch {
    return { hasSavedDraft: false, promptText: "" };
  }
}

export function saveStudioDraft(payload: StudioDraftPayload): void {
  if (typeof window === "undefined") return;
  try {
    const cleanPrompt = payload.promptText === "" ? "" : payload.promptText;
    window.localStorage.setItem(
      STUDIO_DRAFT_KEY,
      JSON.stringify({
        ...payload,
        promptText: cleanPrompt,
      })
    );
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

export function clearStudioDraftPrompt(): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(STUDIO_DRAFT_KEY);
    const parsed = raw
      ? (JSON.parse(raw) as Partial<StudioDraftPayload>)
      : {};
    window.localStorage.setItem(
      STUDIO_DRAFT_KEY,
      JSON.stringify({
        ...parsed,
        promptText: "",
        updatedAt: Date.now(),
      })
    );
  } catch {
    // Ignore
  }
}
