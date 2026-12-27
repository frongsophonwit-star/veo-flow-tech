import { describe, it, expect, beforeEach } from "vitest";
import {
  clearStudioDraftPrompt,
  loadStudioDraft,
  sanitizeStudioPromptText,
  saveStudioDraft,
  STUDIO_DRAFT_KEY,
} from "@/lib/studio/draft-storage";

describe("Round 3.5 — /studio Draft Persistence Helper", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("persists empty string cleanly when cleared and never re-injects '-'", () => {
    saveStudioDraft({
      promptText: "ชายหนุ่มเดินกลางสายฝน",
      enhancedPromptEn: "",
      negativePromptEn: "",
      mode: "text-to-video",
      aspectRatio: "16:9",
      durationSeconds: 10,
      resolution: "768P",
      stylePreset: "cinematic",
      cameraMovement: "static",
      generateAudio: false,
      updatedAt: Date.now(),
    });

    expect(loadStudioDraft()).toEqual({
      hasSavedDraft: true,
      promptText: "ชายหนุ่มเดินกลางสายฝน",
    });

    // Clear prompt to ""
    clearStudioDraftPrompt();

    const afterClear = loadStudioDraft();
    expect(afterClear.hasSavedDraft).toBe(true);
    expect(afterClear.promptText).toBe("");
    expect(afterClear.promptText).not.toBe("-");
  });

  it("sanitizes legacy stray '-' placeholder into empty string", () => {
    window.localStorage.setItem(
      STUDIO_DRAFT_KEY,
      JSON.stringify({ promptText: "-", updatedAt: Date.now() })
    );

    const loaded = loadStudioDraft();
    expect(loaded.hasSavedDraft).toBe(true);
    expect(loaded.promptText).toBe("");
    expect(sanitizeStudioPromptText("  -  ")).toBe("");
    expect(sanitizeStudioPromptText("ฉากภูเขา - ตอนเช้า")).toBe(
      "ฉากภูเขา - ตอนเช้า"
    );
  });
});
