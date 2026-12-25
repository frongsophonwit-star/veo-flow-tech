import { z } from "zod";
import {
  ACTIVE_VIDEO_MODEL_KEY,
  isSafeRemoteHttpsUrl,
} from "@/config/provider-registry";

export const enhancePromptRequestSchema = z
  .object({
    originalThaiPrompt: z.string().max(4000).optional().default(""),
    originalEnglishPrompt: z.string().max(4000).optional().default(""),
    negativePrompt: z.string().max(1500).optional().default(""),
    sceneContext: z.string().max(2000).optional().default(""),
    visualStyle: z.string().max(200).optional().default(""),
    cameraGuidance: z.string().max(2000).optional().default(""),
  })
  .refine(
    (data) =>
      data.originalThaiPrompt.trim().length > 0 ||
      data.originalEnglishPrompt.trim().length > 0,
    {
      message: "กรุณากรอกพรอมต์ภาษาไทยหรือภาษาอังกฤษอย่างน้อย 1 ช่อง",
    }
  );

export type EnhancePromptRequestInput = z.infer<
  typeof enhancePromptRequestSchema
>;

export const createGenerationRequestSchema = z
  .object({
    modelKey: z.enum([ACTIVE_VIDEO_MODEL_KEY], {
      message: "โมเดลที่เลือกไม่อยู่ในรายการที่อนุญาต",
    }),
    mode: z.enum(["text-to-video", "image-to-video"], {
      message: "โหมดการสร้างวิดีโอไม่ถูกต้อง",
    }),
    prompt: z
      .string()
      .trim()
      .min(3, "กรุณากรอกพรอมต์ภาษาอังกฤษอย่างน้อย 3 ตัวอักษร")
      .max(4000, "พรอมต์ยาวเกินขีดจำกัด 4,000 ตัวอักษร"),
    durationSeconds: z
      .union([z.literal(5), z.literal(10), z.literal(15)], {
        message: "ความยาววิดีโอที่รองรับคือ 5, 10 หรือ 15 วินาทีเท่านั้น",
      })
      .default(10),
    resolution: z
      .enum(["480P", "768P", "1080P"], {
        message: "ความละเอียดที่รองรับคือ 480P, 768P หรือ 1080P เท่านั้น",
      })
      .default("768P"),
    aspectRatio: z
      .enum(["16:9", "9:16", "1:1"], {
        message: "อัตราส่วนภาพที่รองรับคือ 16:9, 9:16 หรือ 1:1 เท่านั้น",
      })
      .default("16:9"),
    generateAudio: z.boolean().default(false),
    imageUrl: z.string().optional(),
    confirmed: z.literal(true, {
      message: "กรุณายืนยันประมาณการค่าใช้จ่ายก่อนส่งคำสั่งสร้างวิดีโอ",
    }),
    clientRequestNonce: z.string().min(8).max(128).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === "image-to-video") {
      if (!data.imageUrl || !isSafeRemoteHttpsUrl(data.imageUrl)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["imageUrl"],
          message:
            "โหมดภาพเป็นวิดีโอต้องอัปโหลดภาพไปยังพื้นที่เก็บไฟล์ก่อน (ห้ามใช้ URL แบบ blob://)",
        });
      }
    }
  });

export type CreateGenerationRequestInput = z.infer<
  typeof createGenerationRequestSchema
>;

export const generationStatusRequestSchema = z.object({
  requestId: z
    .string()
    .trim()
    .min(4, "รหัสคำขอ (requestId) ไม่ถูกต้อง")
    .max(200),
  modelKey: z.enum([ACTIVE_VIDEO_MODEL_KEY], {
    message: "โมเดลที่ระบุไม่อยู่ในรายการที่อนุญาต",
  }),
  mode: z.enum(["text-to-video", "image-to-video"], {
    message: "โหมดการสร้างวิดีโอไม่ถูกต้อง",
  }),
});

export type GenerationStatusRequestInput = z.infer<
  typeof generationStatusRequestSchema
>;
