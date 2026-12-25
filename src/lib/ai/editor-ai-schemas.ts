import { z } from "zod";

export const aiImageStyleSchema = z.enum([
  "cinematic",
  "anime",
  "scifi",
  "realistic",
  "thumbnail",
]);

export type AiImageStyle = z.infer<typeof aiImageStyleSchema>;

export const generateImageRequestSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(2, "กรุณาพิมพ์คำอธิบายภาพอย่างน้อย 2 ตัวอักษร")
    .max(1000, "คำอธิบายภาพยาวเกินไป (สูงสุด 1,000 ตัวอักษร)"),
  style: aiImageStyleSchema.default("cinematic"),
  aspectRatio: z.enum(["16:9", "9:16"]).default("16:9"),
});

export type GenerateImageRequest = z.infer<typeof generateImageRequestSchema>;

export const shotFilterPresetSchema = z.enum([
  "none",
  "scifi",
  "cinema",
  "vintage",
  "noir",
  "vivid",
  "night",
]);

export const shotTransitionSchema = z.enum([
  "none",
  "fade-black",
  "dissolve",
  "slide-left",
]);

export const shotFrameFitSchema = z.enum(["contain", "cover", "blur-bg"]);

export const shotTextOverlaySchema = z.object({
  text: z.string().max(180),
  position: z.enum(["top", "center", "bottom"]).default("bottom"),
  fontSize: z.enum(["sm", "md", "lg"]).default("md"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#ffffff"),
  bgOpacity: z.number().min(0).max(1).default(0.6),
});

export const editAssistShotMetaSchema = z.object({
  id: z.string().min(1),
  order: z.number().int().min(0),
  title: z.string().max(120),
  durationSec: z.number().positive(),
  currentFilter: shotFilterPresetSchema.optional(),
  currentSpeed: z.number().min(0.5).max(2).optional(),
  currentText: z.string().max(180).optional(),
});

export const editAssistRequestSchema = z.object({
  instruction: z
    .string()
    .trim()
    .min(2, "กรุณาพิมพ์คำสั่งให้ผู้ช่วย AI อย่างน้อย 2 ตัวอักษร")
    .max(1000, "คำสั่งยาวเกินไป (สูงสุด 1,000 ตัวอักษร)"),
  aspectRatio: z.enum(["16:9", "9:16"]).default("16:9"),
  shots: z.array(editAssistShotMetaSchema).max(60),
  availableSoundIds: z.array(z.string()).max(60).default([]),
});

export type EditAssistRequest = z.infer<typeof editAssistRequestSchema>;

export const editAssistPlanSchema = z.object({
  summaryThai: z.string().min(1).max(600),
  projectUpdates: z
    .object({
      autoDucking: z.boolean().optional(),
      duckingLevel: z.number().min(0.1).max(0.5).optional(),
    })
    .optional(),
  shotUpdates: z
    .array(
      z.object({
        shotId: z.string().min(1),
        filterPreset: shotFilterPresetSchema.optional(),
        speed: z
          .number()
          .refine((v) => [0.5, 0.75, 1, 1.25, 1.5, 2].includes(v), {
            message: "Invalid speed preset",
          })
          .optional(),
        frameFit: shotFrameFitSchema.optional(),
        transitionOut: shotTransitionSchema.optional(),
        transitionDurationSec: z.number().min(0.3).max(1.0).optional(),
        textOverlay: shotTextOverlaySchema.optional(),
      })
    )
    .optional(),
  recommendedSoundIds: z
    .array(
      z.object({
        soundId: z.string().min(1),
        trackType: z.enum(["bgm", "sfx"]),
        loop: z.boolean().optional(),
        startTimeSec: z.number().min(0).default(0),
      })
    )
    .max(6)
    .optional(),
});

export type EditAssistPlan = z.infer<typeof editAssistPlanSchema>;
