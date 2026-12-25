// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import {
  AI_CREDIT_COSTS,
  resetAiRateLimitForTests,
  resolveAiExecutionAuth,
} from "@/lib/ai/cost-guard";
import {
  editAssistPlanSchema,
  generateImageRequestSchema,
} from "@/lib/ai/editor-ai-schemas";

function makeReq(headers?: Record<string, string>): Request {
  return new Request("http://localhost/api/ai/edit-assist", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(headers ?? {}) },
  });
}

describe("Phase 1.9 — AI Cost Guard, BYOK & Action Plan Schemas", () => {
  beforeEach(() => {
    resetAiRateLimitForTests();
  });

  it("defines expected credit costs per AI action", () => {
    expect(AI_CREDIT_COSTS["edit-assist"]).toBe(1);
    expect(AI_CREDIT_COSTS["generate-image"]).toBe(2);
    expect(AI_CREDIT_COSTS["generate-video"]).toBe(15);
  });

  it("prioritizes BYOK header keys with 0 credit cost even for free tier", async () => {
    const req = makeReq({ "x-user-gemini-key": "AIza-user-byok-test" });
    const res = await resolveAiExecutionAuth(req, "generate-image", {
      overrideTier: "free",
      overrideAllowPublicServerAi: false,
    });
    expect(res.mode).toBe("byok");
    expect(res.geminiKey).toBe("AIza-user-byok-test");
    expect(res.creditCost).toBe(0);
  });

  it("blocks non-owner server-key usage when ALLOW_PUBLIC_SERVER_AI is false", async () => {
    const req = makeReq();
    const res = await resolveAiExecutionAuth(req, "edit-assist", {
      overrideTier: "free",
      overrideAllowPublicServerAi: false,
    });
    expect(res.mode).toBe("blocked");
    expect(res.httpStatus).toBe(403);
    expect(res.blockReasonThai).toContain("BYOK");
  });

  it("enforces credit balance when ALLOW_PUBLIC_SERVER_AI is true", async () => {
    const req = makeReq();
    const denied = await resolveAiExecutionAuth(req, "generate-video", {
      overrideTier: "free",
      overrideAllowPublicServerAi: true,
      overrideCreditBalance: 5,
      skipRateLimit: true,
    });
    expect(denied.mode).toBe("blocked");
    expect(denied.httpStatus).toBe(402);

    const allowed = await resolveAiExecutionAuth(req, "generate-video", {
      overrideTier: "pro",
      overrideAllowPublicServerAi: true,
      overrideCreditBalance: 20,
      skipRateLimit: true,
    });
    expect(allowed.mode).toBe("credit-server");
    expect(allowed.creditCost).toBe(15);
  });

  it("enforces per-IP rate limit (20 req/hr) on server-key requests", async () => {
    for (let i = 0; i < 20; i++) {
      const ok = await resolveAiExecutionAuth(
        makeReq({ "x-forwarded-for": "203.0.113.55" }),
        "edit-assist",
        { overrideTier: "owner" }
      );
      expect(ok.mode).toBe("owner-server");
    }

    const blocked = await resolveAiExecutionAuth(
      makeReq({ "x-forwarded-for": "203.0.113.55" }),
      "edit-assist",
      { overrideTier: "owner" }
    );
    expect(blocked.mode).toBe("blocked");
    expect(blocked.httpStatus).toBe(429);
  });

  it("strictly validates AI EditAssistPlan and GenerateImage schemas with Zod", () => {
    const validPlan = editAssistPlanSchema.safeParse({
      summaryThai: "ปรับโทนไซไฟทุกช็อตและเปิดหรี่เพลงอัตโนมัติ",
      projectUpdates: { autoDucking: true, duckingLevel: 0.25 },
      shotUpdates: [
        {
          shotId: "shot-1",
          filterPreset: "scifi",
          speed: 1.25,
          frameFit: "blur-bg",
          transitionOut: "fade-black",
          transitionDurationSec: 0.5,
          textOverlay: {
            text: "เปิดฉากโลกอนาคต",
            position: "bottom",
            fontSize: "lg",
            color: "#ffffff",
            bgOpacity: 0.6,
          },
        },
      ],
      recommendedSoundIds: [
        { soundId: "nature-deep-space", trackType: "bgm", loop: true, startTimeSec: 0 },
      ],
    });
    expect(validPlan.success).toBe(true);

    const badPlan = editAssistPlanSchema.safeParse({
      summaryThai: "ทดสอบ",
      shotUpdates: [{ shotId: "s1", speed: 99 }],
    });
    expect(badPlan.success).toBe(false);

    const validImg = generateImageRequestSchema.safeParse({
      prompt: "เมืองไซเบอร์พังก์ในกรุงเทพฯ",
      style: "scifi",
      aspectRatio: "9:16",
    });
    expect(validImg.success).toBe(true);
  });
});
