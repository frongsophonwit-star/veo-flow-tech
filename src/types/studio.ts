import type { MotionLabSettings } from "@/types/motion";

export type Language = "th" | "en";

export type StudioMode = "text-to-video" | "image-to-video";

export type VisualStylePreset =
  | "cinematic"
  | "realistic"
  | "2d-animation"
  | "3d-animation"
  | "anime";

export type AspectRatio = "16:9" | "9:16" | "1:1" | "21:9";

export type ResolutionOption = "480P" | "720P" | "768P" | "1080P";

export type DurationOption = 5 | 10 | 15;

export type QualityProfile = "draft" | "balanced" | "high";

export type MediaCategory =
  | "original-image"
  | "generated-video"
  | "audio"
  | "thumbnail";

export type GenerationStatus =
  | "waiting"
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "cancelled";

export interface PromptStructure {
  subject: string;
  subjectAppearance: string;
  subjectMovement: string;
  environment: string;
  camera: string;
  lighting: string;
  visualStyle: string;
  atmosphere: string;
  audio: string;
  negativePrompt: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  description: string;
  storagePath?: string;
  aspectRatio: AspectRatio;
  createdAt: number;
  updatedAt: number;
}

export interface SceneRecord {
  id: string;
  projectId: string;
  title: string;
  orderIndex: number;
  mode: StudioMode;
  durationSeconds: DurationOption;
  aspectRatio: AspectRatio;
  resolution: ResolutionOption;
  generateAudio: boolean;
  stylePreset: VisualStylePreset;
  modelId: string;
  promptTh?: string;
  promptEn?: string;
  enhancedPromptEn?: string;
  negativePromptEn?: string;
  structure?: PromptStructure;
  motionSettings?: MotionLabSettings;
  promptId?: string;
  imageAssetId?: string;
  assetId?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface PromptRecord {
  id: string;
  projectId?: string;
  sceneId?: string;
  title: string;
  promptTh?: string;
  promptEn: string;
  enhancedPromptEn?: string;
  negativePromptTh?: string;
  negativePromptEn?: string;
  structure?: PromptStructure;
  isFavorite: boolean;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export interface GenerationRecord {
  id: string;
  projectId: string;
  sceneId?: string;
  title?: string;
  providerId: string;
  modelId: string;
  modelName?: string;
  endpointId?: string;
  requestId?: string;
  mode: StudioMode;
  promptTh?: string;
  promptEn: string;
  enhancedPromptEn?: string;
  negativePromptTh?: string;
  negativePromptEn?: string;
  style: VisualStylePreset;
  aspectRatio: AspectRatio;
  durationSeconds: number;
  resolution: ResolutionOption;
  generateAudio?: boolean;
  quality: QualityProfile;
  status: GenerationStatus;
  estimatedCostUsd?: number;
  actualCostUsd?: number;
  imageUrl?: string;
  videoUrl?: string;
  outputAssetId?: string;
  errorMessageTh?: string;
  errorTechnical?: string;
  createdAt: number;
  updatedAt: number;
}

export interface MediaAssetRecord {
  id: string;
  projectId: string;
  sceneId?: string;
  category: MediaCategory;
  name: string;
  mimeType: string;
  sizeBytes: number;
  durationSeconds?: number;
  width?: number;
  height?: number;
  localPath?: string;
  blob?: Blob;
  createdAt: number;
}

export interface AppSettingsRecord {
  id: "default";
  language: Language;
  aiGenerationLanguage: "en";
  qualityProfile: QualityProfile;
  defaultDurationSeconds: DurationOption;
  defaultAspectRatio: AspectRatio;
  defaultResolution: ResolutionOption;
  localStoragePath: string;
  updatedAt: number;
}

export interface ModelCatalogRecord {
  id: string;
  providerId: "fal" | "gemini";
  name: string;
  category: "video" | "prompt-enhancement";
  supportedModes: StudioMode[];
  supportsNativeCameraControl: boolean;
  supportsAudioGeneration: boolean;
  maxDurationSeconds?: number;
  resolutions: ResolutionOption[];
  connectionStatus: "not-connected" | "connected";
  pricingNoteTh: string;
  capabilityNoteTh: string;
  updatedAt: number;
}

export interface ApiUsageRecord {
  id: string;
  providerId: "fal" | "gemini";
  modelId: string;
  generationId?: string;
  estimatedCostUsd: number;
  actualCostUsd?: number;
  status: "estimated" | "billed" | "failed";
  createdAt: number;
}

export type AudioAssetCategory = "voice" | "sfx" | "bgm";

export interface AudioAsset {
  id: string;
  name: string;
  category: AudioAssetCategory;
  mimeType: string;
  durationSec: number;
  blob: Blob;
  createdAt: number;
}

export type EditorAspectRatio = "16:9" | "9:16";

export type ShotSpeed = 0.5 | 0.75 | 1 | 1.25 | 1.5 | 2;

export type ShotFilterPreset =
  | "none"
  | "scifi"
  | "cinema"
  | "vintage"
  | "noir"
  | "vivid"
  | "night";

export type ShotTransitionType =
  | "none"
  | "fade-black"
  | "crossfade"
  | "dissolve"
  | "slide-left"
  | "slide-right"
  | "zoom-in"
  | "flash-white";

export type TextOverlayPosition = "top" | "center" | "bottom";
export type TextOverlayFontSize = "sm" | "md" | "lg";
export type ShotFrameFit = "contain" | "cover" | "blur-bg";

export interface ShotTextOverlay {
  text: string;
  position: TextOverlayPosition;
  fontSize: TextOverlayFontSize;
  color: string;
  bgOpacity: number; // 0 - 1
}

export interface EditorShot {
  id: string;
  order: number;
  title: string;
  sourceType: "upload" | "library";
  mediaType?: "video" | "image"; // default 'video'
  videoBlob?: Blob;
  imageBlob?: Blob;
  mediaAssetId?: string;
  generationId?: string;
  videoUrlFallback?: string;
  thumbnailDataUrl?: string;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  volume: number; // 0 - 2
  muted: boolean;
  voiceAssetId?: string;
  voiceOffsetSec: number;
  voiceVolume: number; // 0 - 2
  // Phase 1.5 optional creative fields (backward-compatible)
  speed?: number; // 0.5 | 0.75 | 1 | 1.25 | 1.5 | 2 (default 1)
  filterPreset?: ShotFilterPreset; // default 'none'
  brightness?: number; // -0.5 to 0.5 (default 0)
  contrast?: number; // 0.5 to 1.5 (default 1)
  saturation?: number; // 0 to 2 (default 1)
  transitionOut?: ShotTransitionType; // default 'none'
  transitionDurationSec?: number; // 0.3 to 1.0 (default 0.5)
  audioFadeInSec?: number; // 0 to 2 (default 0)
  audioFadeOutSec?: number; // 0 to 2 (default 0)
  textOverlay?: ShotTextOverlay;
  // Phase 1.8 optional layout field
  frameFit?: ShotFrameFit; // default 'contain'
}

export interface EditorTrackAudio {
  id: string;
  audioAssetId: string;
  trackType: "sfx" | "bgm";
  startTimeSec: number;
  trimStartSec: number;
  trimEndSec: number;
  volume: number; // 0 - 2
  muted: boolean;
  loop?: boolean; // seamless loop across duration (default false)
  fadeOutSec?: number; // smooth ending fade-out duration in seconds (default 0)
}

export interface EditorProject {
  id: string;
  name: string;
  aspectRatio: EditorAspectRatio;
  shots: EditorShot[];
  bgmTracks: EditorTrackAudio[];
  // Phase 1.8 optional auto-ducking settings
  autoDucking?: boolean; // default false
  duckingLevel?: number; // 0.1 to 0.5 (default 0.25)
  updatedAt: number;
  createdAt: number;
}
