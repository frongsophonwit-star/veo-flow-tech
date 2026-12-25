import { NextResponse } from "next/server";
import { createGenerationRequestSchema } from "@/lib/providers/schemas";
import { getServerProviders } from "@/lib/providers/provider-registry-server";
import {
  ProviderApiError,
  ProviderConfigurationError,
} from "@/lib/providers/fal-adapter";
import { resolveAiExecutionAuth } from "@/lib/ai/cost-guard";

const RECENT_NONCE_TTL_MS = 5 * 60 * 1000;
const recentNonces = new Map<string, number>();

function pruneExpiredNonces(now: number): void {
  for (const [key, timestamp] of recentNonces.entries()) {
    if (now - timestamp > RECENT_NONCE_TTL_MS) {
      recentNonces.delete(key);
    }
  }
}

export function resetGenerationNonceCacheForTests(): void {
  recentNonces.clear();
}

export async function POST(request: Request) {
  try {
    const rawBody: unknown = await request.json();
    const parsed = createGenerationRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          errorCode: "VALIDATION_ERROR",
          errorTh:
            firstIssue?.message ??
            "พารามิเตอร์สำหรับสร้างวิดีโอไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง",
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const now = Date.now();
    pruneExpiredNonces(now);

    if (data.clientRequestNonce) {
      if (recentNonces.has(data.clientRequestNonce)) {
        return NextResponse.json(
          {
            errorCode: "DUPLICATE_SUBMISSION",
            errorTh:
              "คำสั่งนี้ถูกส่งไปแล้ว ระบบป้องกันการส่งซ้ำเพื่อหลีกเลี่ยงการถูกเรียกเก็บเงินสองครั้ง",
          },
          { status: 409 }
        );
      }
      recentNonces.set(data.clientRequestNonce, now);
    }

    const auth = await resolveAiExecutionAuth(request, "generate-video");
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
    const submitted = await providers.video.submitVideoJob({
      modelKey: data.modelKey,
      mode: data.mode,
      prompt: data.prompt,
      durationSeconds: data.durationSeconds,
      resolution: data.resolution,
      aspectRatio: data.aspectRatio,
      generateAudio: data.generateAudio,
      imageUrl: data.imageUrl,
    });

    return NextResponse.json(
      {
        requestId: submitted.requestId,
        providerId: submitted.providerId,
        modelKey: submitted.modelKey,
        endpointId: submitted.endpointId,
        mode: data.mode,
        status: submitted.status,
        estimatedCostUsd: submitted.estimatedCostUsd,
        createdAt: now,
      },
      { status: 202 }
    );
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
    console.error("[VEO_FLOW_TECH:api/generations]", error);
    return NextResponse.json(
      {
        errorCode: "GENERATION_SUBMIT_FAILED",
        errorTh:
          "ไม่สามารถส่งคำสั่งสร้างวิดีโอได้ กรุณาตรวจสอบสถานะงานก่อนลองส่งใหม่เพื่อป้องกันการเรียกเก็บเงินซ้ำ",
      },
      { status: 500 }
    );
  }
}
