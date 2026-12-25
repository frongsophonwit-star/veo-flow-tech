import { NextResponse } from "next/server";
import { enhancePromptRequestSchema } from "@/lib/providers/schemas";
import { getServerProviders } from "@/lib/providers/provider-registry-server";
import {
  ProviderApiError,
  ProviderConfigurationError,
} from "@/lib/providers/fal-adapter";
import { resolveAiExecutionAuth } from "@/lib/ai/cost-guard";

export async function POST(request: Request) {
  try {
    const rawBody: unknown = await request.json();
    const parsed = enhancePromptRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          errorCode: "VALIDATION_ERROR",
          errorTh:
            firstIssue?.message ??
            "ข้อมูลพรอมต์ไม่ถูกต้อง กรุณาตรวจสอบก่อนลองใหม่",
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
            "ไม่สามารถใช้งาน AI ได้ในขณะนี้ กรุณาใส่คีย์ส่วนตัว (BYOK) ที่หน้าตั้งค่า",
        },
        { status: auth.httpStatus ?? 403 }
      );
    }

    const providers = getServerProviders();
    const result = await providers.prompt.enhancePrompt(parsed.data);

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof ProviderConfigurationError) {
      return NextResponse.json(
        { errorCode: error.code, errorTh: error.userMessageTh },
        { status: 503 }
      );
    }
    if (error instanceof ProviderApiError) {
      return NextResponse.json(
        { errorCode: error.code, errorTh: error.userMessageTh },
        { status: error.statusCode }
      );
    }
    console.error("[VEO_FLOW_TECH:api/ai/enhance-prompt]", error);
    return NextResponse.json(
      {
        errorCode: "INTERNAL_ERROR",
        errorTh: "ไม่สามารถประมวลผลคำขอปรับปรุงพรอมต์ได้ในขณะนี้",
      },
      { status: 500 }
    );
  }
}
