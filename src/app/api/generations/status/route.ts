import { NextResponse } from "next/server";
import { generationStatusRequestSchema } from "@/lib/providers/schemas";
import { getServerProviders } from "@/lib/providers/provider-registry-server";
import {
  ProviderApiError,
  ProviderConfigurationError,
} from "@/lib/providers/fal-adapter";

export async function POST(request: Request) {
  try {
    const rawBody: unknown = await request.json();
    const parsed = generationStatusRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          errorCode: "VALIDATION_ERROR",
          errorTh:
            firstIssue?.message ?? "ข้อมูลสำหรับตรวจสอบสถานะงานไม่ถูกต้อง",
        },
        { status: 400 }
      );
    }

    const providers = getServerProviders();
    const statusResult = await providers.video.checkVideoJobStatus(parsed.data);

    return NextResponse.json(statusResult, { status: 200 });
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
    console.error("[VEO_FLOW_TECH:api/generations/status]", error);
    return NextResponse.json(
      {
        errorCode: "STATUS_CHECK_FAILED",
        errorTh: "ไม่สามารถตรวจสอบสถานะงานจาก fal.ai ได้ในขณะนี้",
      },
      { status: 500 }
    );
  }
}
