import type {
  AllowedVideoModelKey,
} from "@/config/provider-registry";
import type { AspectRatio, DurationOption, StudioMode } from "@/types/studio";

export type NormalizedJobStatus =
  | "waiting"
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "cancelled";

export interface SubmitVideoJobParams {
  modelKey: AllowedVideoModelKey;
  mode: StudioMode;
  prompt: string;
  durationSeconds: DurationOption;
  resolution: "480P" | "768P" | "1080P";
  aspectRatio: AspectRatio;
  generateAudio: boolean;
  imageUrl?: string;
}

export interface SubmitVideoJobResult {
  providerId: "fal";
  modelKey: AllowedVideoModelKey;
  endpointId: string;
  requestId: string;
  status: NormalizedJobStatus;
  estimatedCostUsd: number;
}

export interface CheckVideoJobStatusParams {
  modelKey: AllowedVideoModelKey;
  mode: StudioMode;
  requestId: string;
}

export interface CheckVideoJobStatusResult {
  requestId: string;
  status: NormalizedJobStatus;
  queuePosition?: number;
  videoUrl?: string;
  contentType?: string;
  fileSizeBytes?: number;
  errorMessageTh?: string;
}

export interface VideoProviderAdapter {
  readonly providerId: "fal";
  isConfigured(): boolean;
  submitVideoJob(params: SubmitVideoJobParams): Promise<SubmitVideoJobResult>;
  checkVideoJobStatus(
    params: CheckVideoJobStatusParams
  ): Promise<CheckVideoJobStatusResult>;
  uploadImage(file: Blob, fileName: string, mimeType: string): Promise<string>;
}

export interface EnhancePromptParams {
  originalThaiPrompt: string;
  originalEnglishPrompt: string;
  negativePrompt: string;
  sceneContext: string;
  visualStyle: string;
  cameraGuidance: string;
}

export interface EnhancePromptResult {
  originalThaiPrompt: string;
  enhancedEnglishPrompt: string;
  suggestedNegativePrompt: string;
  explanationThai: string;
  modelUsed: string;
}

export interface PromptProviderAdapter {
  readonly providerId: "gemini";
  isConfigured(): boolean;
  getConfiguredModel(): string;
  enhancePrompt(params: EnhancePromptParams): Promise<EnhancePromptResult>;
}
