import { NextResponse } from "next/server";
import {
  enhancePromptLocalPlaceholder,
  type PromptEnhancementRequest,
} from "@/lib/prompt/prompt-assistant";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<PromptEnhancementRequest>;
    const promptTh = typeof body.promptTh === "string" ? body.promptTh : "";
    const promptEn = typeof body.promptEn === "string" ? body.promptEn : "";

    if (!promptTh.trim() && !promptEn.trim() && !body.structure) {
      return NextResponse.json(
        {
          errorTh: "กรุณากรอกคำอธิบายภาษาไทย ภาษาอังกฤษ หรือโครงสร้างพรอมต์อย่างน้อย 1 ช่อง",
          errorCode: "EMPTY_PROMPT_INPUT",
        },
        { status: 400 }
      );
    }

    // Phase 2 uses the local placeholder strictly until real Gemini API
    // integration is connected on the server side in Phase 4.
    const result = enhancePromptLocalPlaceholder({
      promptTh,
      promptEn,
      structure: body.structure,
      stylePreset: body.stylePreset,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("[VEO_FLOW_TECH:api/prompt/enhance]", error);
    return NextResponse.json(
      {
        errorTh: "ไม่สามารถประมวลผลคำขอปรับปรุงพรอมต์ได้ กรุณาลองใหม่อีกครั้ง",
        errorCode: "PROMPT_ENHANCE_FAILED",
      },
      { status: 500 }
    );
  }
}
