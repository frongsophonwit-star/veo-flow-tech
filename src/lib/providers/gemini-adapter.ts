import "server-only";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { ProviderApiError, ProviderConfigurationError } from "./fal-adapter";
import type {
  EnhancePromptParams,
  EnhancePromptResult,
  PromptProviderAdapter,
} from "./types";

const DEFAULT_GEMINI_TEXT_MODEL = "gemini-2.5-flash";

const geminiJsonOutputSchema = z.object({
  enhancedEnglishPrompt: z.string().min(1),
  suggestedNegativePrompt: z.string().optional().default(""),
  explanationThai: z.string().optional().default(""),
});

function getGeminiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() ?? "";
}

function getGeminiModel(): string {
  return process.env.GEMINI_TEXT_MODEL?.trim() || DEFAULT_GEMINI_TEXT_MODEL;
}

export const geminiPromptAdapter: PromptProviderAdapter = {
  providerId: "gemini",

  isConfigured(): boolean {
    return getGeminiKey().length > 0;
  },

  getConfiguredModel(): string {
    return getGeminiModel();
  },

  async enhancePrompt(
    params: EnhancePromptParams
  ): Promise<EnhancePromptResult> {
    const apiKey = getGeminiKey();
    if (!apiKey) {
      throw new ProviderConfigurationError(
        "ยังไม่ได้ตั้งค่า GEMINI_API_KEY ในไฟล์ .env.local ฝั่งเซิร์ฟเวอร์",
        "Missing GEMINI_API_KEY environment variable"
      );
    }

    const model = getGeminiModel();
    const ai = new GoogleGenAI({ apiKey });

    const systemInstruction = [
      "You are an expert AI video cinematography prompt director.",
      "Convert the user's Thai and/or English description into a single, clear, professional English video generation prompt.",
      "Rules:",
      "1. Preserve the user's original meaning faithfully.",
      "2. Improve visual clarity, subject detail, environment, motion, camera framing, and lighting.",
      "3. NEVER invent unrelated characters, plot twists, or events that contradict the user's input.",
      "4. Output ONLY valid JSON with keys: enhancedEnglishPrompt (string), suggestedNegativePrompt (string), explanationThai (short Thai summary of improvements).",
    ].join("\n");

    const userContent = JSON.stringify(
      {
        originalThaiPrompt: params.originalThaiPrompt,
        originalEnglishPrompt: params.originalEnglishPrompt,
        negativePrompt: params.negativePrompt,
        sceneContext: params.sceneContext,
        visualStyle: params.visualStyle,
        cameraGuidance: params.cameraGuidance,
      },
      null,
      2
    );

    try {
      const response = await ai.models.generateContent({
        model,
        contents: `${systemInstruction}\n\nUser Input:\n${userContent}`,
        config: {
          responseMimeType: "application/json",
          temperature: 0.4,
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        throw new ProviderApiError({
          code: "GEMINI_EMPTY_RESPONSE",
          statusCode: 502,
          userMessageTh: "ไม่ได้รับข้อความตอบกลับจาก Gemini API กรุณาลองใหม่อีกครั้ง",
          technicalMessage: "Gemini returned an empty text payload",
        });
      }

      const parsedJson: unknown = JSON.parse(rawText);
      const validated = geminiJsonOutputSchema.parse(parsedJson);

      return {
        originalThaiPrompt: params.originalThaiPrompt.trim(),
        enhancedEnglishPrompt: validated.enhancedEnglishPrompt.trim(),
        suggestedNegativePrompt:
          validated.suggestedNegativePrompt.trim() ||
          params.negativePrompt.trim() ||
          "blurry, distorted proportions, flicker, watermark, low resolution",
        explanationThai:
          validated.explanationThai.trim() ||
          "ปรับปรุงพรอมต์ภาษาอังกฤษให้ชัดเจนและเหมาะกับการสร้างวิดีโอแล้ว โดยคงความหมายเดิมไว้ครบถ้วน",
        modelUsed: model,
      };
    } catch (error) {
      if (error instanceof ProviderApiError) throw error;
      const rawMessage =
        error instanceof Error ? error.message : "Unknown Gemini API error";
      console.error("[VEO_FLOW_TECH:gemini-adapter:enhancePrompt]", {
        model,
        message: rawMessage,
      });

      const isAuth =
        rawMessage.includes("401") ||
        rawMessage.includes("403") ||
        rawMessage.toLowerCase().includes("api key");

      throw new ProviderApiError({
        code: isAuth ? "GEMINI_AUTH_FAILED" : "GEMINI_API_ERROR",
        statusCode: isAuth ? 401 : 502,
        userMessageTh: isAuth
          ? "การยืนยันตัวตนกับ Gemini API ล้มเหลว กรุณาตรวจสอบ GEMINI_API_KEY ใน .env.local"
          : "ไม่สามารถเรียกใช้งาน Gemini API เพื่อปรับปรุงพรอมต์ได้ในขณะนี้",
        technicalMessage: rawMessage,
      });
    }
  },
};
