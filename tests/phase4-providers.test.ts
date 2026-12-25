// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  ACTIVE_VIDEO_MODEL_KEY,
  estimateGenerationCostUsd,
  isSafeRemoteHttpsUrl,
} from "@/config/provider-registry";
import {
  resetServerProvidersForTests,
  setServerProvidersForTests,
} from "@/lib/providers/provider-registry-server";
import {
  ProviderApiError,
  ProviderConfigurationError,
} from "@/lib/providers/fal-adapter";
import { GET as getAiStatus } from "@/app/api/ai/status/route";
import { POST as postEnhancePrompt } from "@/app/api/ai/enhance-prompt/route";
import {
  POST as postGenerations,
  resetGenerationNonceCacheForTests,
} from "@/app/api/generations/route";
import { POST as postGenerationStatus } from "@/app/api/generations/status/route";
import { POST as postUploadImage } from "@/app/api/uploads/images/route";
import type {
  PromptProviderAdapter,
  VideoProviderAdapter,
} from "@/lib/providers/types";

function jsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("Phase 4 Real Provider Routes & Security (Mocked Network — 0 Credits Spent)", () => {
  beforeEach(() => {
    resetServerProvidersForTests();
    resetGenerationNonceCacheForTests();
  });

  afterEach(() => {
    resetServerProvidersForTests();
    resetGenerationNonceCacheForTests();
    vi.restoreAllMocks();
  });

  it("calculates centralized H3 Max Turbo reference pricing accurately", () => {
    expect(
      estimateGenerationCostUsd({
        modelKey: ACTIVE_VIDEO_MODEL_KEY,
        resolution: "480P",
        durationSeconds: 10,
      })
    ).toBe(0.25);
    expect(
      estimateGenerationCostUsd({
        modelKey: ACTIVE_VIDEO_MODEL_KEY,
        resolution: "768P",
        durationSeconds: 10,
      })
    ).toBe(0.4);
    expect(
      estimateGenerationCostUsd({
        modelKey: ACTIVE_VIDEO_MODEL_KEY,
        resolution: "1080P",
        durationSeconds: 10,
      })
    ).toBe(0.8);
  });

  it("validates remote result video URLs strictly as HTTPS", () => {
    expect(isSafeRemoteHttpsUrl("https://v3.fal.media/files/abc/video.mp4")).toBe(
      true
    );
    expect(isSafeRemoteHttpsUrl("http://insecure.example.com/v.mp4")).toBe(false);
    expect(isSafeRemoteHttpsUrl("blob:http://localhost:3000/123")).toBe(false);
    expect(isSafeRemoteHttpsUrl("javascript:alert(1)")).toBe(false);
  });

  it("reports missing API keys safely via GET /api/ai/status without exposing secrets", async () => {
    const mockVideo: VideoProviderAdapter = {
      providerId: "fal",
      isConfigured: () => false,
      submitVideoJob: vi.fn(),
      checkVideoJobStatus: vi.fn(),
      uploadImage: vi.fn(),
    };
    const mockPrompt: PromptProviderAdapter = {
      providerId: "gemini",
      isConfigured: () => false,
      getConfiguredModel: () => "gemini-2.5-flash",
      enhancePrompt: vi.fn(),
    };
    setServerProvidersForTests({ video: mockVideo, prompt: mockPrompt });

    const res = await getAiStatus();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.providers.fal.configured).toBe(false);
    expect(data.providers.gemini.configured).toBe(false);
    expect(JSON.stringify(data)).not.toContain("FAL_KEY");
    expect(JSON.stringify(data)).not.toContain("GEMINI_API_KEY");
  });

  it("rejects invalid prompt, unsupported duration, missing confirmation, and missing/blob image for I2V", async () => {
    // 1. Invalid prompt
    const badPrompt = await postGenerations(
      jsonRequest("http://localhost/api/generations", {
        modelKey: ACTIVE_VIDEO_MODEL_KEY,
        mode: "text-to-video",
        prompt: "hi",
        durationSeconds: 10,
        resolution: "768P",
        aspectRatio: "16:9",
        generateAudio: false,
        confirmed: true,
      })
    );
    expect(badPrompt.status).toBe(400);

    // 2. Unsupported duration
    const badDuration = await postGenerations(
      jsonRequest("http://localhost/api/generations", {
        modelKey: ACTIVE_VIDEO_MODEL_KEY,
        mode: "text-to-video",
        prompt: "Cinematic sunrise over mountains",
        durationSeconds: 30,
        resolution: "768P",
        aspectRatio: "16:9",
        generateAudio: false,
        confirmed: true,
      })
    );
    expect(badDuration.status).toBe(400);

    // 3. Missing cost confirmation
    const unconfirmed = await postGenerations(
      jsonRequest("http://localhost/api/generations", {
        modelKey: ACTIVE_VIDEO_MODEL_KEY,
        mode: "text-to-video",
        prompt: "Cinematic sunrise over mountains",
        durationSeconds: 10,
        resolution: "768P",
        aspectRatio: "16:9",
        generateAudio: false,
        confirmed: false,
      })
    );
    expect(unconfirmed.status).toBe(400);

    // 4. Missing image or blob URL for I2V
    const blobImage = await postGenerations(
      jsonRequest("http://localhost/api/generations", {
        modelKey: ACTIVE_VIDEO_MODEL_KEY,
        mode: "image-to-video",
        prompt: "Slow orbital push-in",
        durationSeconds: 10,
        resolution: "768P",
        aspectRatio: "16:9",
        generateAudio: false,
        imageUrl: "blob:http://localhost:3000/fake-blob",
        confirmed: true,
      })
    );
    expect(blobImage.status).toBe(400);
  });

  it("rejects invalid image files on POST /api/uploads/images", async () => {
    const form = new FormData();
    form.append(
      "file",
      new File(["not-an-image"], "script.pdf", { type: "application/pdf" })
    );
    const req = new Request("http://localhost/api/uploads/images", {
      method: "POST",
      body: form,
    });

    const res = await postUploadImage(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.errorCode).toBe("INVALID_TYPE");
  });

  it("handles missing FAL_KEY, fal auth failure, and queue submission failure cleanly", async () => {
    const basePayload = {
      modelKey: ACTIVE_VIDEO_MODEL_KEY,
      mode: "text-to-video",
      prompt: "A drone flying over neon Bangkok at night",
      durationSeconds: 10,
      resolution: "768P",
      aspectRatio: "16:9",
      generateAudio: true,
      confirmed: true,
    };

    // Missing API key -> 503
    setServerProvidersForTests({
      video: {
        providerId: "fal",
        isConfigured: () => false,
        submitVideoJob: async () => {
          throw new ProviderConfigurationError(
            "ยังไม่ได้ตั้งค่า FAL_KEY",
            "Missing FAL_KEY"
          );
        },
        checkVideoJobStatus: vi.fn(),
        uploadImage: vi.fn(),
      },
    });
    const missingKeyRes = await postGenerations(
      jsonRequest("http://localhost/api/generations", basePayload)
    );
    expect(missingKeyRes.status).toBe(503);

    // Fal Auth Failure -> 401
    setServerProvidersForTests({
      video: {
        providerId: "fal",
        isConfigured: () => true,
        submitVideoJob: async () => {
          throw new ProviderApiError({
            code: "FAL_AUTH_FAILED",
            statusCode: 401,
            userMessageTh: "การยืนยันตัวตนกับ fal.ai ล้มเหลว",
            technicalMessage: "401 Unauthorized",
          });
        },
        checkVideoJobStatus: vi.fn(),
        uploadImage: vi.fn(),
      },
    });
    const authFailRes = await postGenerations(
      jsonRequest("http://localhost/api/generations", basePayload)
    );
    expect(authFailRes.status).toBe(401);

    // Queue submission failure -> 502
    setServerProvidersForTests({
      video: {
        providerId: "fal",
        isConfigured: () => true,
        submitVideoJob: async () => {
          throw new ProviderApiError({
            code: "FAL_API_ERROR",
            statusCode: 502,
            userMessageTh: "ส่งงานเข้าคิวไม่สำเร็จ",
            technicalMessage: "502 Bad Gateway",
          });
        },
        checkVideoJobStatus: vi.fn(),
        uploadImage: vi.fn(),
      },
    });
    const queueFailRes = await postGenerations(
      jsonRequest("http://localhost/api/generations", basePayload)
    );
    expect(queueFailRes.status).toBe(502);
  });

  it("prevents duplicate submissions with clientRequestNonce and tracks processing, completed, and failed statuses", async () => {
    const submitSpy = vi.fn().mockResolvedValue({
      providerId: "fal",
      modelKey: ACTIVE_VIDEO_MODEL_KEY,
      endpointId: "minimax/h3-max-turbo/text-to-video",
      requestId: "fal-req-12345",
      status: "queued",
      estimatedCostUsd: 0.4,
    });

    const statusSpy = vi
      .fn()
      .mockResolvedValueOnce({
        requestId: "fal-req-12345",
        status: "processing",
      })
      .mockResolvedValueOnce({
        requestId: "fal-req-12345",
        status: "completed",
        videoUrl: "https://v3.fal.media/files/test/output.mp4",
        contentType: "video/mp4",
      })
      .mockResolvedValueOnce({
        requestId: "fal-req-99999",
        status: "failed",
        errorMessageTh: "การสร้างวิดีโอล้มเหลว",
      });

    setServerProvidersForTests({
      video: {
        providerId: "fal",
        isConfigured: () => true,
        submitVideoJob: submitSpy,
        checkVideoJobStatus: statusSpy,
        uploadImage: vi.fn(),
      },
    });

    const payload = {
      modelKey: ACTIVE_VIDEO_MODEL_KEY,
      mode: "text-to-video",
      prompt: "Rainy neon street in Bangkok, slow dolly forward",
      durationSeconds: 10,
      resolution: "768P",
      aspectRatio: "16:9",
      generateAudio: true,
      confirmed: true,
      clientRequestNonce: "nonce-unique-12345678",
    };

    // First submission succeeds (202)
    const first = await postGenerations(
      jsonRequest("http://localhost/api/generations", payload)
    );
    expect(first.status).toBe(202);
    expect(submitSpy).toHaveBeenCalledTimes(1);

    // Duplicate submission with same nonce blocked (409)
    const duplicate = await postGenerations(
      jsonRequest("http://localhost/api/generations", payload)
    );
    expect(duplicate.status).toBe(409);
    expect(submitSpy).toHaveBeenCalledTimes(1);

    // Status: processing
    const s1 = await postGenerationStatus(
      jsonRequest("http://localhost/api/generations/status", {
        requestId: "fal-req-12345",
        modelKey: ACTIVE_VIDEO_MODEL_KEY,
        mode: "text-to-video",
      })
    );
    expect((await s1.json()).status).toBe("processing");

    // Status: completed with valid HTTPS videoUrl
    const s2 = await postGenerationStatus(
      jsonRequest("http://localhost/api/generations/status", {
        requestId: "fal-req-12345",
        modelKey: ACTIVE_VIDEO_MODEL_KEY,
        mode: "text-to-video",
      })
    );
    const s2Body = await s2.json();
    expect(s2Body.status).toBe("completed");
    expect(s2Body.videoUrl).toBe("https://v3.fal.media/files/test/output.mp4");

    // Status: failed
    const s3 = await postGenerationStatus(
      jsonRequest("http://localhost/api/generations/status", {
        requestId: "fal-req-99999",
        modelKey: ACTIVE_VIDEO_MODEL_KEY,
        mode: "text-to-video",
      })
    );
    expect((await s3.json()).status).toBe("failed");
  });

  it("handles Gemini API prompt enhancement success and failure cleanly", async () => {
    // Gemini failure
    setServerProvidersForTests({
      prompt: {
        providerId: "gemini",
        isConfigured: () => true,
        getConfiguredModel: () => "gemini-2.5-flash",
        enhancePrompt: async () => {
          throw new ProviderApiError({
            code: "GEMINI_API_ERROR",
            statusCode: 502,
            userMessageTh: "ไม่สามารถเรียกใช้งาน Gemini API ได้ในขณะนี้",
            technicalMessage: "Upstream 502",
          });
        },
      },
    });

    const failRes = await postEnhancePrompt(
      jsonRequest("http://localhost/api/ai/enhance-prompt", {
        originalThaiPrompt: "ฉากพระอาทิตย์ตกริมทะเล",
      })
    );
    expect(failRes.status).toBe(502);

    // Gemini success
    setServerProvidersForTests({
      prompt: {
        providerId: "gemini",
        isConfigured: () => true,
        getConfiguredModel: () => "gemini-2.5-flash",
        enhancePrompt: async (p) => ({
          originalThaiPrompt: p.originalThaiPrompt,
          enhancedEnglishPrompt:
            "Golden sunset over calm ocean waves, warm cinematic glow",
          suggestedNegativePrompt: "blurry, watermark",
          explanationThai: "ขยายรายละเอียดแสงเย็นและคลื่นทะเลให้ชัดเจนขึ้น",
          modelUsed: "gemini-2.5-flash",
        }),
      },
    });

    const okRes = await postEnhancePrompt(
      jsonRequest("http://localhost/api/ai/enhance-prompt", {
        originalThaiPrompt: "ฉากพระอาทิตย์ตกริมทะเล",
      })
    );
    expect(okRes.status).toBe(200);
    const okData = await okRes.json();
    expect(okData.originalThaiPrompt).toBe("ฉากพระอาทิตย์ตกริมทะเล");
    expect(okData.enhancedEnglishPrompt).toContain("Golden sunset");
  });
});
