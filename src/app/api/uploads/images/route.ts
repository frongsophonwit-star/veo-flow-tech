import { NextResponse } from "next/server";
import { validateImageFile } from "@/lib/media/image-validator";
import { getServerProviders } from "@/lib/providers/provider-registry-server";
import {
  ProviderApiError,
  ProviderConfigurationError,
} from "@/lib/providers/fal-adapter";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const fileEntry = formData.get("file");

    if (!(fileEntry instanceof File)) {
      return NextResponse.json(
        {
          errorCode: "MISSING_FILE",
          errorTh: "ไม่พบไฟล์ภาพในคำขออัปโหลด กรุณาเลือกไฟล์ภาพก่อน",
        },
        { status: 400 }
      );
    }

    const validation = validateImageFile({
      name: fileEntry.name,
      type: fileEntry.type,
      size: fileEntry.size,
    });

    if (!validation.valid) {
      return NextResponse.json(
        {
          errorCode: validation.errorCode ?? "INVALID_IMAGE",
          errorTh:
            validation.errorMessageTh ??
            "ไฟล์ภาพไม่ผ่านการตรวจสอบชนิดหรือขนาดไฟล์",
        },
        { status: 400 }
      );
    }

    const providers = getServerProviders();
    const imageUrl = await providers.video.uploadImage(
      fileEntry,
      fileEntry.name,
      fileEntry.type
    );

    return NextResponse.json(
      {
        imageUrl,
        fileName: fileEntry.name,
        mimeType: fileEntry.type,
        sizeBytes: fileEntry.size,
      },
      { status: 200 }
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
    console.error("[VEO_FLOW_TECH:api/uploads/images]", error);
    return NextResponse.json(
      {
        errorCode: "UPLOAD_FAILED",
        errorTh: "ไม่สามารถอัปโหลดไฟล์ภาพไปยังพื้นที่จัดเก็บของ fal.ai ได้",
      },
      { status: 500 }
    );
  }
}
