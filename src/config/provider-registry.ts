import type {
  AspectRatio,
  DurationOption,
  ResolutionOption,
  StudioMode,
} from "@/types/studio";

export const ACTIVE_VIDEO_MODEL_KEY = "minimax-h3-max-turbo" as const;

export type AllowedVideoModelKey = typeof ACTIVE_VIDEO_MODEL_KEY;

export interface VideoModelDefinition {
  key: AllowedVideoModelKey;
  providerId: "fal";
  providerName: "fal.ai";
  displayName: string;
  apiReady: boolean;
  endpoints: Record<StudioMode, string>;
  supportedModes: StudioMode[];
  supportedDurations: DurationOption[];
  defaultDuration: DurationOption;
  supportedResolutions: ResolutionOption[];
  defaultResolution: ResolutionOption;
  supportedAspectRatios: AspectRatio[];
  defaultAspectRatio: AspectRatio;
  supportsAudioToggle: boolean;
  promptExpansionMode: "balanced";
  safetyCheckerEnabled: boolean;
  pricingPerSecondUsd: Record<"480P" | "768P" | "1080P", number>;
  pricingDisclaimerTh: string;
}

export const VIDEO_MODEL_REGISTRY: Record<
  AllowedVideoModelKey,
  VideoModelDefinition
> = {
  [ACTIVE_VIDEO_MODEL_KEY]: {
    key: ACTIVE_VIDEO_MODEL_KEY,
    providerId: "fal",
    providerName: "fal.ai",
    displayName: "MiniMax H3 Max Turbo",
    apiReady: true,
    endpoints: {
      "text-to-video": "minimax/h3-max-turbo/text-to-video",
      "image-to-video": "minimax/h3-max-turbo/image-to-video",
    },
    supportedModes: ["text-to-video", "image-to-video"],
    supportedDurations: [5, 10, 15],
    defaultDuration: 10,
    supportedResolutions: ["480P", "768P", "1080P"],
    defaultResolution: "768P",
    supportedAspectRatios: ["16:9", "9:16", "1:1"],
    defaultAspectRatio: "16:9",
    supportsAudioToggle: true,
    promptExpansionMode: "balanced",
    safetyCheckerEnabled: true,
    pricingPerSecondUsd: {
      "480P": 0.025,
      "768P": 0.04,
      "1080P": 0.08,
    },
    pricingDisclaimerTh:
      "ราคาประมาณการอ้างอิงจากอัตรา fal.ai ($0.025/วิ ที่ 480P, $0.04/วิ ที่ 768P, $0.08/วิ ที่ 1080P) และอาจเปลี่ยนแปลงตามอัตราปัจจุบันของผู้ให้บริการ",
  },
};

export const ALLOWED_VIDEO_MODEL_KEYS = Object.keys(
  VIDEO_MODEL_REGISTRY
) as AllowedVideoModelKey[];

export function isAllowedVideoModelKey(
  key: string
): key is AllowedVideoModelKey {
  return Object.prototype.hasOwnProperty.call(VIDEO_MODEL_REGISTRY, key);
}

export function getVideoModelDefinition(
  key: string
): VideoModelDefinition | null {
  if (!isAllowedVideoModelKey(key)) return null;
  return VIDEO_MODEL_REGISTRY[key];
}

export function estimateGenerationCostUsd(params: {
  modelKey: AllowedVideoModelKey;
  resolution: "480P" | "768P" | "1080P";
  durationSeconds: DurationOption;
}): number {
  const model = VIDEO_MODEL_REGISTRY[params.modelKey];
  const rate = model.pricingPerSecondUsd[params.resolution];
  return Number((rate * params.durationSeconds).toFixed(4));
}

export function isSafeRemoteHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}
