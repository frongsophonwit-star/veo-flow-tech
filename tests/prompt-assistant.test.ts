import { describe, it, expect } from "vitest";
import {
  compilePromptStructure,
  enhancePromptLocalPlaceholder,
} from "@/lib/prompt/prompt-assistant";

describe("Prompt Structure & Local Placeholder Assistant", () => {
  it("compiles all 10 prompt sections cleanly into English", () => {
    const compiled = compilePromptStructure({
      subject: "Glass perfume bottle",
      subjectAppearance: "crystal clear with gold cap",
      subjectMovement: "fine mist drifting slowly",
      environment: "matte black marble pedestal",
      camera: "slow orbital macro shot",
      lighting: "warm golden rim light",
      visualStyle: "commercial studio cinematography",
      atmosphere: "calm luxury",
      audio: "soft ambient shimmer",
      negativePrompt: "fingerprints, watermark",
    });

    expect(compiled.promptEn).toContain("Glass perfume bottle");
    expect(compiled.promptEn).toContain("camera: slow orbital macro shot");
    expect(compiled.promptEn).toContain("audio cues: soft ambient shimmer");
    expect(compiled.negativePromptEn).toBe("fingerprints, watermark");
  });

  it("preserves original Thai and English prompts separately in placeholder mode", () => {
    const result = enhancePromptLocalPlaceholder({
      promptTh: "ถนนกรุงเทพยามค่ำคืนหลังฝนตก แสงนีออนสะท้อนบนถนนเปียก",
      promptEn: "Rain-slicked Bangkok street at night with neon reflections",
      stylePreset: "cinematic",
    });

    expect(result.mode).toBe("local-placeholder");
    expect(result.providerConnected).toBe(false);
    expect(result.originalThaiPrompt).toContain("ถนนกรุงเทพ");
    expect(result.originalEnglishPrompt).toContain("Bangkok street");
    expect(result.enhancedEnglishPrompt).toContain("Bangkok street");
    expect(result.enhancedEnglishPrompt).toContain("cinematic film look");
  });
});
