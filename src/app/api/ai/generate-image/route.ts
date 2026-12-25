import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { resolveAiExecutionAuth } from "@/lib/ai/cost-guard";
import {
  generateImageRequestSchema,
  type AiImageStyle,
} from "@/lib/ai/editor-ai-schemas";

const STYLE_MODIFIERS: Record<AiImageStyle, string> = {
  cinematic:
    "cinematic film still, dramatic lighting, shallow depth of field, rich color grading, ultra detailed",
  anime:
    "high quality modern anime key visual, clean linework, vibrant atmospheric lighting, Studio-grade illustration",
  scifi:
    "futuristic sci-fi concept art, sleek cyberpunk neon accents, volumetric atmosphere, ultra crisp detail",
  realistic:
    "photorealistic 8k photograph, natural lighting, authentic textures, sharp lens clarity",
  thumbnail:
    "eye-catching YouTube thumbnail composition, bold high-contrast focal subject, clean negative space, vibrant colors",
};

function getImagenModel(): string {
  return process.env.GEMINI_IMAGE_MODEL?.trim() || "imagen-3.0-generate-002";
}

function getGeminiNativeImageModel(): string {
  return (
    process.env.GEMINI_NATIVE_IMAGE_MODEL?.trim() ||
    "gemini-2.5-flash-image-preview"
  );
}

export async function POST(request: Request) {
  try {
    const rawBody: unknown = await request.json();
    const parsed = generateImageRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          errorCode: "VALIDATION_ERROR",
          errorTh:
            parsed.error.issues[0]?.message ??
            "ข้อมูลสำหรับสร้างภาพไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง",
        },
        { status: 400 }
      );
    }

    const auth = await resolveAiExecutionAuth(request, "generate-image");
    if (auth.mode === "blocked") {
      return NextResponse.json(
        {
          errorCode: "AI_COST_GUARD_BLOCKED",
          errorTh:
            auth.blockReasonThai ??
            "ไม่สามารถสร้างภาพ AI ได้ในขณะนี้ กรุณาใส่คีย์ Gemini ส่วนตัว (BYOK) ในหน้าตั้งค่า",
        },
        { status: auth.httpStatus ?? 403 }
      );
    }

    if (!auth.geminiKey) {
      return NextResponse.json(
        {
          errorCode: "MISSING_GEMINI_KEY",
          errorTh:
            "ยังไม่ได้ตั้งค่า Gemini API Key กรุณาใส่คีย์ส่วนตัว (BYOK) ในหน้าตั้งค่า หรือกำหนด GEMINI_API_KEY ใน .env.local",
        },
        { status: 503 }
      );
    }

    const { prompt, style, aspectRatio } = parsed.data;
    const styledPrompt = `${prompt}. Style: ${STYLE_MODIFIERS[style]}. Aspect ratio: ${aspectRatio}.`;

    const ai = new GoogleGenAI({ apiKey: auth.geminiKey });
    let imageBase64: string | null = null;
    let mimeType = "image/png";
    let lastErrorMessage = "";

    // Attempt 1: Imagen model via generateImages
    try {
      const imagenRes = await ai.models.generateImages({
        model: getImagenModel(),
        prompt: styledPrompt,
        config: {
          numberOfImages: 1,
          aspectRatio,
        },
      });
      const img = imagenRes.generatedImages?.[0]?.image;
      if (img?.imageBytes) {
        imageBase64 = img.imageBytes;
        mimeType = img.mimeType || "image/png";
      }
    } catch (err) {
      lastErrorMessage = err instanceof Error ? err.message : "Imagen error";
    }

    // Attempt 2: Fallback to Gemini native image generation
    if (!imageBase64) {
      try {
        const contentRes = await ai.models.generateContent({
          model: getGeminiNativeImageModel(),
          contents: styledPrompt,
          config: {
            responseModalities: ["IMAGE", "TEXT"],
          },
        });

        const parts = contentRes.candidates?.[0]?.content?.parts ?? [];
        for (const part of parts) {
          if (part.inlineData?.data) {
            imageBase64 = part.inlineData.data;
            mimeType = part.inlineData.mimeType || "image/png";
            break;
          }
        }
      } catch (err) {
        lastErrorMessage =
          err instanceof Error ? err.message : lastErrorMessage;
      }
    }

    if (!imageBase64) {
      await auth.refundCredits?.();
      const lower = lastErrorMessage.toLowerCase();
      const isAuth =
        lower.includes("401") ||
        lower.includes("403") ||
        lower.includes("api key") ||
        lower.includes("permission");
      const isQuota =
        lower.includes("429") ||
        lower.includes("quota") ||
        lower.includes("billing") ||
        lower.includes("resource_exhausted");

      return NextResponse.json(
        {
          errorCode: isAuth
            ? "GEMINI_AUTH_FAILED"
            : isQuota
              ? "GEMINI_IMAGE_QUOTA"
              : "GEMINI_IMAGE_FAILED",
          errorTh: isAuth
            ? "คีย์ Gemini API ไม่ถูกต้องหรือไม่มีสิทธิ์เข้าถึงโมเดลสร้างภาพ กรุณาตรวจสอบคีย์ในหน้าตั้งค่า"
            : isQuota
              ? "โควตาการสร้างภาพของคีย์ Gemini นี้เต็มหรือยังไม่เปิดใช้งานการสร้างภาพ (Image Generation)"
              : "ไม่สามารถสร้างภาพด้วย Gemini ได้ในขณะนี้ กรุณาลองใหม่หรือเปลี่ยนคำอธิบายภาพ",
        },
        { status: isAuth ? 401 : isQuota ? 429 : 502 }
      );
    }

    return NextResponse.json(
      {
        imageDataUrl: `data:${mimeType};base64,${imageBase64}`,
        mimeType,
        revisedPrompt: styledPrompt,
        modeUsed: auth.mode,
        creditCost: auth.creditCost,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[VEO_FLOW_TECH:api/ai/generate-image]", {
      message: error instanceof Error ? error.message : "Unknown error",
    });
    return NextResponse.json(
      {
        errorCode: "INTERNAL_ERROR",
        errorTh: "เกิดข้อผิดพลาดระหว่างสร้างภาพ AI กรุณาลองใหม่อีกครั้ง",
      },
      { status: 500 }
    );
  }
}
