import "server-only";
import { createFalClient } from "@fal-ai/client";
import {
  estimateGenerationCostUsd,
  isSafeRemoteHttpsUrl,
  VIDEO_MODEL_REGISTRY,
} from "@/config/provider-registry";
import type {
  CheckVideoJobStatusParams,
  CheckVideoJobStatusResult,
  NormalizedJobStatus,
  SubmitVideoJobParams,
  SubmitVideoJobResult,
  VideoProviderAdapter,
} from "./types";

export class ProviderConfigurationError extends Error {
  readonly code = "PROVIDER_NOT_CONFIGURED";
  readonly userMessageTh: string;

  constructor(userMessageTh: string, technicalMessage: string) {
    super(technicalMessage);
    this.name = "ProviderConfigurationError";
    this.userMessageTh = userMessageTh;
  }
}

export class ProviderApiError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly userMessageTh: string;

  constructor(params: {
    code: string;
    statusCode: number;
    userMessageTh: string;
    technicalMessage: string;
  }) {
    super(params.technicalMessage);
    this.name = "ProviderApiError";
    this.code = params.code;
    this.statusCode = params.statusCode;
    this.userMessageTh = params.userMessageTh;
  }
}

function getFalKey(): string {
  return process.env.FAL_KEY?.trim() ?? "";
}

function createServerFalClient() {
  const credentials = getFalKey();
  if (!credentials) {
    throw new ProviderConfigurationError(
      "ยังไม่ได้ตั้งค่า FAL_KEY ในไฟล์ .env.local ฝั่งเซิร์ฟเวอร์",
      "Missing FAL_KEY environment variable"
    );
  }
  return createFalClient({ credentials });
}

function mapFalError(error: unknown, context: string): ProviderApiError {
  if (error instanceof ProviderApiError) return error;
  if (error instanceof ProviderConfigurationError) {
    return new ProviderApiError({
      code: error.code,
      statusCode: 503,
      userMessageTh: error.userMessageTh,
      technicalMessage: error.message,
    });
  }

  const rawMessage =
    error instanceof Error ? error.message : "Unknown fal.ai API error";
  const statusFromErr =
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof (error as { status: unknown }).status === "number"
      ? (error as { status: number }).status
      : 502;

  console.error(`[VEO_FLOW_TECH:fal-adapter:${context}]`, {
    status: statusFromErr,
    message: rawMessage,
  });

  if (statusFromErr === 401 || statusFromErr === 403) {
    return new ProviderApiError({
      code: "FAL_AUTH_FAILED",
      statusCode: 401,
      userMessageTh:
        "การยืนยันตัวตนกับ fal.ai ล้มเหลว กรุณาตรวจสอบ FAL_KEY ในไฟล์ .env.local",
      technicalMessage: rawMessage,
    });
  }

  if (statusFromErr === 429) {
    return new ProviderApiError({
      code: "FAL_RATE_LIMITED",
      statusCode: 429,
      userMessageTh:
        "คำขอไปยัง fal.ai เกินขีดจำกัดชั่วคราว กรุณารอสักครู่แล้วลองตรวจสอบใหม่",
      technicalMessage: rawMessage,
    });
  }

  return new ProviderApiError({
    code: "FAL_API_ERROR",
    statusCode: statusFromErr >= 400 && statusFromErr < 600 ? statusFromErr : 502,
    userMessageTh:
      "ไม่สามารถติดต่อผู้ให้บริการ fal.ai ได้ในขณะนี้ กรุณาตรวจสอบบันทึกเซิร์ฟเวอร์",
    technicalMessage: rawMessage,
  });
}

function normalizeFalQueueStatus(rawStatus: string): NormalizedJobStatus {
  switch (rawStatus) {
    case "IN_QUEUE":
      return "queued";
    case "IN_PROGRESS":
      return "processing";
    case "COMPLETED":
      return "completed";
    case "FAILED":
      return "failed";
    default:
      return "waiting";
  }
}

function extractVideoFromFalData(data: unknown): {
  videoUrl?: string;
  contentType?: string;
  fileSizeBytes?: number;
} {
  if (!data || typeof data !== "object") return {};
  const record = data as Record<string, unknown>;
  const video =
    record.video && typeof record.video === "object"
      ? (record.video as Record<string, unknown>)
      : null;

  const candidateUrl = video?.url ?? record.video_url ?? record.url;
  if (!isSafeRemoteHttpsUrl(candidateUrl)) {
    return {};
  }

  return {
    videoUrl: candidateUrl,
    contentType:
      typeof video?.content_type === "string" ? video.content_type : "video/mp4",
    fileSizeBytes:
      typeof video?.file_size === "number" ? video.file_size : undefined,
  };
}

export const falVideoAdapter: VideoProviderAdapter = {
  providerId: "fal",

  isConfigured(): boolean {
    return getFalKey().length > 0;
  },

  async uploadImage(
    file: Blob,
    fileName: string,
    mimeType: string
  ): Promise<string> {
    try {
      const client = createServerFalClient();
      const uploadFile = new File([file], fileName, { type: mimeType });
      const uploadedUrl = await client.storage.upload(uploadFile);

      if (!isSafeRemoteHttpsUrl(uploadedUrl)) {
        throw new ProviderApiError({
          code: "INVALID_UPLOAD_URL",
          statusCode: 502,
          userMessageTh:
            "URL ภาพที่ได้รับจากพื้นที่จัดเก็บไฟล์ fal.ai ไม่ถูกต้อง",
          technicalMessage: "fal.storage.upload returned a non-HTTPS URL",
        });
      }

      return uploadedUrl;
    } catch (error) {
      throw mapFalError(error, "uploadImage");
    }
  },

  async submitVideoJob(
    params: SubmitVideoJobParams
  ): Promise<SubmitVideoJobResult> {
    const model = VIDEO_MODEL_REGISTRY[params.modelKey];
    const endpointId = model.endpoints[params.mode];
    const estimatedCostUsd = estimateGenerationCostUsd({
      modelKey: params.modelKey,
      resolution: params.resolution,
      durationSeconds: params.durationSeconds,
    });

    const inputPayload: Record<string, unknown> = {
      prompt: params.prompt,
      duration: params.durationSeconds,
      resolution: params.resolution,
      generate_audio: params.generateAudio,
      prompt_optimizer: model.promptExpansionMode,
      enable_safety_checker: model.safetyCheckerEnabled,
    };

    if (params.mode === "text-to-video") {
      inputPayload.aspect_ratio = params.aspectRatio;
    } else if (params.mode === "image-to-video") {
      if (!isSafeRemoteHttpsUrl(params.imageUrl)) {
        throw new ProviderApiError({
          code: "INVALID_IMAGE_URL",
          statusCode: 400,
          userMessageTh: "กรุณาอัปโหลดภาพไปยัง fal.ai ก่อนส่งคำสั่งสร้างวิดีโอ",
          technicalMessage: "Invalid or missing HTTPS image_url for I2V",
        });
      }
      inputPayload.image_url = params.imageUrl;
    }

    try {
      const client = createServerFalClient();
      const queued = await client.queue.submit(endpointId, {
        input: inputPayload,
      });

      if (!queued?.request_id) {
        throw new ProviderApiError({
          code: "MISSING_REQUEST_ID",
          statusCode: 502,
          userMessageTh: "ไม่ได้รับรหัสคำขอ (request_id) จาก fal.ai",
          technicalMessage: "fal.queue.submit did not return request_id",
        });
      }

      return {
        providerId: "fal",
        modelKey: params.modelKey,
        endpointId,
        requestId: queued.request_id,
        status: "queued",
        estimatedCostUsd,
      };
    } catch (error) {
      throw mapFalError(error, "submitVideoJob");
    }
  },

  async checkVideoJobStatus(
    params: CheckVideoJobStatusParams
  ): Promise<CheckVideoJobStatusResult> {
    const model = VIDEO_MODEL_REGISTRY[params.modelKey];
    const endpointId = model.endpoints[params.mode];

    try {
      const client = createServerFalClient();
      const queueStatus = await client.queue.status(endpointId, {
        requestId: params.requestId,
        logs: false,
      });

      const normalized = normalizeFalQueueStatus(String(queueStatus.status));
      const queuePosition =
        "queue_position" in queueStatus &&
        typeof queueStatus.queue_position === "number"
          ? queueStatus.queue_position
          : undefined;

      if (normalized !== "completed") {
        return {
          requestId: params.requestId,
          status: normalized,
          queuePosition,
        };
      }

      const result = await client.queue.result(endpointId, {
        requestId: params.requestId,
      });
      const extracted = extractVideoFromFalData(result.data);

      if (!extracted.videoUrl) {
        return {
          requestId: params.requestId,
          status: "failed",
          errorMessageTh:
            "งานเสร็จสมบูรณ์แต่ไม่พบลิงก์ไฟล์วิดีโอ HTTPS ที่ถูกต้องจาก fal.ai",
        };
      }

      return {
        requestId: params.requestId,
        status: "completed",
        videoUrl: extracted.videoUrl,
        contentType: extracted.contentType,
        fileSizeBytes: extracted.fileSizeBytes,
      };
    } catch (error) {
      throw mapFalError(error, "checkVideoJobStatus");
    }
  },
};
