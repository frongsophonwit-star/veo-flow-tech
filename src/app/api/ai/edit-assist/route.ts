import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { resolveAiExecutionAuth } from "@/lib/ai/cost-guard";
import {
  editAssistPlanSchema,
  editAssistRequestSchema,
  type EditAssistPlan,
} from "@/lib/ai/editor-ai-schemas";

function getGeminiTextModel(): string {
  return process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-2.5-flash";
}

export async function POST(request: Request) {
  try {
    const rawBody: unknown = await request.json();
    const parsed = editAssistRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          errorCode: "VALIDATION_ERROR",
          errorTh:
            parsed.error.issues[0]?.message ??
            "ข้อมูลคำสั่งผู้ช่วย AI ไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง",
        },
        { status: 400 }
      );
    }

    const auth = await resolveAiExecutionAuth(request, "edit-assist");
    if (auth.mode === "blocked") {
      return NextResponse.json(
        {
          errorCode: "AI_COST_GUARD_BLOCKED",
          errorTh:
            auth.blockReasonThai ??
            "ไม่สามารถใช้งานผู้ช่วย AI ได้ในขณะนี้ กรุณาใส่คีย์ Gemini ส่วนตัว (BYOK) ในหน้าตั้งค่า",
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

    const { instruction, aspectRatio, shots, availableSoundIds } = parsed.data;
    const validShotIds = new Set(shots.map((s) => s.id));
    const validSoundIds = new Set(availableSoundIds);

    const systemPrompt = [
      "You are a professional Thai video editor assistant for Veo Flow Tech.",
      "Given the user's Thai editing instruction and lightweight shot metadata, return ONLY a valid JSON Action Plan.",
      "Allowed values:",
      '- filterPreset: "none" | "scifi" | "cinema" | "vintage" | "noir" | "vivid" | "night"',
      "- speed: 0.5 | 0.75 | 1 | 1.25 | 1.5 | 2",
      '- frameFit: "contain" | "cover" | "blur-bg"',
      '- transitionOut: "none" | "fade-black" | "dissolve" | "slide-left"',
      "- transitionDurationSec: number between 0.3 and 1.0",
      '- textOverlay: { text (Thai, concise), position: "top"|"center"|"bottom", fontSize: "sm"|"md"|"lg", color: "#hex6", bgOpacity: 0..1 }',
      "- projectUpdates: { autoDucking?: boolean, duckingLevel?: number (0.15..0.5) }",
      "- recommendedSoundIds: array of { soundId (MUST be from availableSoundIds), trackType: \"bgm\"|\"sfx\", loop?: boolean, startTimeSec: number }",
      "Rules:",
      "1. summaryThai MUST be a short, friendly Thai summary of the exact edits.",
      "2. ONLY reference shotIds present in the input shots array.",
      "3. ONLY reference soundIds present in availableSoundIds.",
      "4. Output ONLY JSON, no markdown code fences.",
    ].join("\n");

    const ai = new GoogleGenAI({ apiKey: auth.geminiKey });
    const response = await ai.models.generateContent({
      model: getGeminiTextModel(),
      contents: `${systemPrompt}\n\nInput:\n${JSON.stringify({
        instruction,
        aspectRatio,
        shots,
        availableSoundIds,
      })}`,
      config: {
        responseMimeType: "application/json",
        temperature: 0.35,
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      await auth.refundCredits?.();
      return NextResponse.json(
        {
          errorCode: "GEMINI_EMPTY_RESPONSE",
          errorTh: "ไม่ได้รับแผนการตัดต่อจาก Gemini กรุณาลองใหม่อีกครั้ง",
        },
        { status: 502 }
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        {
          errorCode: "AI_MALFORMED_JSON",
          errorTh: "รูปแบบคำตอบจาก AI ไม่ถูกต้อง ระบบจึงยกเลิกเพื่อป้องกันข้อมูลไทม์ไลน์เสียหาย",
        },
        { status: 502 }
      );
    }

    const validated = editAssistPlanSchema.safeParse(parsedJson);
    if (!validated.success) {
      return NextResponse.json(
        {
          errorCode: "AI_SCHEMA_MISMATCH",
          errorTh: "แผนการตัดต่อจาก AI ไม่ตรงตามโครงสร้างที่ปลอดภัย กรุณาลองสั่งใหม่อีกครั้ง",
        },
        { status: 502 }
      );
    }

    // Sanitize against hallucinated shotIds or soundIds
    const safePlan: EditAssistPlan = {
      summaryThai: validated.data.summaryThai,
      projectUpdates: validated.data.projectUpdates,
      shotUpdates: validated.data.shotUpdates?.filter((u) =>
        validShotIds.has(u.shotId)
      ),
      recommendedSoundIds: validated.data.recommendedSoundIds?.filter((s) =>
        validSoundIds.has(s.soundId)
      ),
    };

    return NextResponse.json(
      {
        plan: safePlan,
        modeUsed: auth.mode,
        creditCost: auth.creditCost,
      },
      { status: 200 }
    );
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : "Unknown error";
    console.error("[VEO_FLOW_TECH:api/ai/edit-assist]", { message: rawMsg });

    const lower = rawMsg.toLowerCase();
    const isAuth =
      lower.includes("401") ||
      lower.includes("403") ||
      lower.includes("api key");
    const isQuota = lower.includes("429") || lower.includes("quota");

    return NextResponse.json(
      {
        errorCode: isAuth
          ? "GEMINI_AUTH_FAILED"
          : isQuota
            ? "GEMINI_QUOTA"
            : "GEMINI_EDIT_ASSIST_FAILED",
        errorTh: isAuth
          ? "คีย์ Gemini API ไม่ถูกต้อง กรุณาตรวจสอบคีย์ในหน้าตั้งค่า"
          : isQuota
            ? "โควตา Gemini API เต็มชั่วคราว กรุณารอสักครู่แล้วลองใหม่"
            : "ไม่สามารถเรียกผู้ช่วยตัดต่อ AI ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง",
      },
      { status: isAuth ? 401 : isQuota ? 429 : 502 }
    );
  }
}
