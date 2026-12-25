import { NextResponse } from "next/server";
import {
  ACTIVE_VIDEO_MODEL_KEY,
  VIDEO_MODEL_REGISTRY,
} from "@/config/provider-registry";
import { getServerProviders } from "@/lib/providers/provider-registry-server";

export async function GET() {
  const providers = getServerProviders();
  const falConfigured = providers.video.isConfigured();
  const geminiConfigured = providers.prompt.isConfigured();

  return NextResponse.json(
    {
      providers: {
        fal: {
          id: "fal",
          name: "fal.ai",
          configured: falConfigured,
          statusTh: falConfigured ? "เชื่อมต่อแล้ว (พร้อมใช้งาน)" : "ยังไม่เชื่อมต่อ",
        },
        gemini: {
          id: "gemini",
          name: "Google Gemini API",
          configured: geminiConfigured,
          model: providers.prompt.getConfiguredModel(),
          statusTh: geminiConfigured
            ? "เชื่อมต่อแล้ว (พร้อมใช้งาน)"
            : "ยังไม่เชื่อมต่อ",
        },
      },
      models: [VIDEO_MODEL_REGISTRY[ACTIVE_VIDEO_MODEL_KEY]],
    },
    { status: 200 }
  );
}
