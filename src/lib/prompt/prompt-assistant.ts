import { STYLE_PRESETS } from "@/config/studio-config";
import type { PromptStructure, VisualStylePreset } from "@/types/studio";

export interface PromptEnhancementRequest {
  promptTh: string;
  promptEn: string;
  structure?: Partial<PromptStructure>;
  stylePreset?: VisualStylePreset;
}

export interface PromptEnhancementResponse {
  originalThaiPrompt: string;
  originalEnglishPrompt: string;
  enhancedEnglishPrompt: string;
  negativePromptEn: string;
  mode: "local-placeholder" | "gemini";
  providerConnected: boolean;
  noticeTh: string;
}

/**
 * Compiles the 10-section prompt structure into a clean, professional English
 * video generation prompt without adding unrelated characters or events.
 */
export function compilePromptStructure(
  structure: Partial<PromptStructure>
): { promptEn: string; negativePromptEn: string } {
  const orderedParts: string[] = [];

  if (structure.subject?.trim()) {
    orderedParts.push(structure.subject.trim());
  }
  if (structure.subjectAppearance?.trim()) {
    orderedParts.push(structure.subjectAppearance.trim());
  }
  if (structure.subjectMovement?.trim()) {
    orderedParts.push(structure.subjectMovement.trim());
  }
  if (structure.environment?.trim()) {
    orderedParts.push(`set in ${structure.environment.trim()}`);
  }
  if (structure.camera?.trim()) {
    orderedParts.push(`camera: ${structure.camera.trim()}`);
  }
  if (structure.lighting?.trim()) {
    orderedParts.push(`lighting: ${structure.lighting.trim()}`);
  }
  if (structure.visualStyle?.trim()) {
    orderedParts.push(`style: ${structure.visualStyle.trim()}`);
  }
  if (structure.atmosphere?.trim()) {
    orderedParts.push(`atmosphere: ${structure.atmosphere.trim()}`);
  }
  if (structure.audio?.trim()) {
    orderedParts.push(`audio cues: ${structure.audio.trim()}`);
  }

  return {
    promptEn: orderedParts.join(", "),
    negativePromptEn: structure.negativePrompt?.trim() ?? "",
  };
}

/**
 * Temporary Phase 2 local placeholder enhancer.
 * Preserves the original Thai and English prompts separately without calling
 * external providers or inventing unrelated characters/events.
 * Real Gemini API integration will replace this path in Phase 4.
 */
export function enhancePromptLocalPlaceholder(
  input: PromptEnhancementRequest
): PromptEnhancementResponse {
  const originalThaiPrompt = input.promptTh.trim();
  const originalEnglishPrompt = input.promptEn.trim();
  const compiled = input.structure
    ? compilePromptStructure(input.structure)
    : { promptEn: "", negativePromptEn: "" };

  const styleInfo = STYLE_PRESETS.find((p) => p.id === input.stylePreset);
  const segments: string[] = [];

  if (originalEnglishPrompt) {
    segments.push(originalEnglishPrompt);
  }
  if (compiled.promptEn && !originalEnglishPrompt.includes(compiled.promptEn)) {
    segments.push(compiled.promptEn);
  }
  if (
    styleInfo?.promptFragmentEn &&
    !segments.join(" ").toLowerCase().includes(styleInfo.id)
  ) {
    segments.push(styleInfo.promptFragmentEn);
  }

  let enhancedEnglishPrompt = segments.join(", ").trim();

  if (!enhancedEnglishPrompt && originalThaiPrompt) {
    enhancedEnglishPrompt =
      "[Pending Gemini Thai-to-English translation in Phase 4] " +
      "Cinematic video scene based on Thai brief — edit this English prompt before generation.";
  }

  return {
    originalThaiPrompt,
    originalEnglishPrompt,
    enhancedEnglishPrompt,
    negativePromptEn:
      compiled.negativePromptEn ||
      "blurry, distorted proportions, flicker, watermark, low resolution",
    mode: "local-placeholder",
    providerConnected: false,
    noticeTh:
      "ผลลัพธ์นี้สร้างจากตัวช่วยจัดโครงสร้างในเครื่องชั่วคราว (ยังไม่เชื่อมต่อ Gemini API — การแปลและปรับปรุงพรอมต์จากภาษาไทยด้วย Gemini จริงจะเปิดใช้งานในระยะที่ 4)",
  };
}
