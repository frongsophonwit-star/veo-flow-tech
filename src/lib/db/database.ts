import Dexie, { type EntityTable } from "dexie";
import { createSafeId } from "@/lib/utils/id";
import {
  EMPTY_PROMPT_STRUCTURE,
  INITIAL_MODEL_CATALOG,
  STUDIO_DEFAULTS,
} from "@/config/studio-config";
import type {
  ApiUsageRecord,
  AppSettingsRecord,
  AudioAsset,
  AudioAssetCategory,
  EditorAspectRatio,
  EditorProject,
  GenerationRecord,
  MediaAssetRecord,
  ModelCatalogRecord,
  ProjectRecord,
  PromptRecord,
  SceneRecord,
} from "@/types/studio";
import type { MotionLabSettings, MotionPresetRecord } from "@/types/motion";

export class VeoFlowDatabase extends Dexie {
  projects!: EntityTable<ProjectRecord, "id">;
  scenes!: EntityTable<SceneRecord, "id">;
  prompts!: EntityTable<PromptRecord, "id">;
  generations!: EntityTable<GenerationRecord, "id">;
  media_assets!: EntityTable<MediaAssetRecord, "id">;
  app_settings!: EntityTable<AppSettingsRecord, "id">;
  model_catalog!: EntityTable<ModelCatalogRecord, "id">;
  api_usage!: EntityTable<ApiUsageRecord, "id">;
  motion_presets!: EntityTable<MotionPresetRecord, "id">;
  editorProjects!: EntityTable<EditorProject, "id">;
  audioAssets!: EntityTable<AudioAsset, "id">;

  constructor() {
    super("VeoFlowTechDB");
    this.version(1).stores({
      projects: "id, name, updatedAt, createdAt",
      assets: "id, projectId, category, createdAt",
      jobs: "id, projectId, providerId, status, createdAt",
      prompts: "id, title, isFavorite, createdAt",
      settings: "id",
    });

    this.version(2).stores({
      projects: "id, name, updatedAt, createdAt",
      scenes: "id, projectId, orderIndex, updatedAt",
      prompts: "id, projectId, title, isFavorite, createdAt",
      generations: "id, projectId, providerId, modelId, status, createdAt",
      media_assets: "id, projectId, category, createdAt",
      app_settings: "id",
      model_catalog: "id, providerId, category, connectionStatus",
      api_usage: "id, providerId, modelId, status, createdAt",
    });

    this.version(3).stores({
      projects: "id, name, updatedAt, createdAt",
      scenes: "id, projectId, orderIndex, updatedAt",
      prompts: "id, projectId, sceneId, title, isFavorite, createdAt",
      generations: "id, projectId, sceneId, providerId, modelId, status, createdAt",
      media_assets: "id, projectId, sceneId, category, createdAt",
      app_settings: "id",
      model_catalog: "id, providerId, category, connectionStatus",
      api_usage: "id, providerId, modelId, status, createdAt",
    });

    this.version(4).stores({
      projects: "id, name, updatedAt, createdAt",
      scenes: "id, projectId, orderIndex, updatedAt",
      prompts: "id, projectId, sceneId, title, isFavorite, createdAt",
      generations: "id, projectId, sceneId, providerId, modelId, status, createdAt",
      media_assets: "id, projectId, sceneId, category, createdAt",
      app_settings: "id",
      model_catalog: "id, providerId, category, connectionStatus",
      api_usage: "id, providerId, modelId, status, createdAt",
      motion_presets: "id, name, createdAt, updatedAt",
    });

    this.version(5).stores({
      projects: "id, name, updatedAt, createdAt",
      scenes: "id, projectId, orderIndex, updatedAt",
      prompts: "id, projectId, sceneId, title, isFavorite, createdAt",
      generations: "id, projectId, sceneId, providerId, modelId, status, createdAt",
      media_assets: "id, projectId, sceneId, category, createdAt",
      app_settings: "id",
      model_catalog: "id, providerId, category, connectionStatus",
      api_usage: "id, providerId, modelId, status, createdAt",
      motion_presets: "id, name, createdAt, updatedAt",
      editorProjects: "id, name, updatedAt, createdAt",
      audioAssets: "id, name, category, createdAt",
    });
  }
}

export const db = new VeoFlowDatabase();

// Release stale IndexedDB connections cleanly so old tabs never block new tabs on mobile Chrome
if (typeof window !== "undefined") {
  db.on("versionchange", () => {
    db.close();
  });
  db.on("blocked", () => {
    console.warn(
      "[VEO_FLOW_TECH:Dexie] IndexedDB open/upgrade is blocked by another tab."
    );
  });
}

export const DEFAULT_SETTINGS: AppSettingsRecord = {
  id: "default",
  language: STUDIO_DEFAULTS.language,
  aiGenerationLanguage: STUDIO_DEFAULTS.aiGenerationLanguage,
  qualityProfile: STUDIO_DEFAULTS.qualityProfile,
  defaultDurationSeconds: STUDIO_DEFAULTS.durationSeconds,
  defaultAspectRatio: STUDIO_DEFAULTS.aspectRatio,
  defaultResolution: STUDIO_DEFAULTS.resolution,
  localStoragePath: "",
  updatedAt: 0,
};

export async function getOrInitSettings(): Promise<AppSettingsRecord> {
  const existing = await db.app_settings.get("default");
  if (existing) return existing;
  const initial: AppSettingsRecord = {
    ...DEFAULT_SETTINGS,
    updatedAt: Date.now(),
  };
  await db.app_settings.put(initial);
  return initial;
}

export async function seedModelCatalogIfEmpty(): Promise<void> {
  const count = await db.model_catalog.count();
  if (count > 0) return;
  const now = Date.now();
  await db.model_catalog.bulkPut(
    INITIAL_MODEL_CATALOG.map((item) => ({ ...item, updatedAt: now }))
  );
}

export async function createProject(
  input: Pick<ProjectRecord, "name" | "description" | "aspectRatio"> & {
    storagePath?: string;
  }
): Promise<ProjectRecord> {
  const now = Date.now();
  const project: ProjectRecord = {
    id: createSafeId(),
    name: input.name.trim(),
    description: input.description.trim(),
    aspectRatio: input.aspectRatio,
    storagePath: input.storagePath?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  };
  await db.projects.add(project);
  return project;
}

export async function renameProject(
  projectId: string,
  newName: string
): Promise<void> {
  const trimmed = newName.trim();
  if (!trimmed) return;
  await db.projects.update(projectId, {
    name: trimmed,
    updatedAt: Date.now(),
  });
}

export async function deleteProjectCascade(projectId: string): Promise<void> {
  await db.transaction(
    "rw",
    [db.projects, db.scenes, db.prompts, db.media_assets, db.generations],
    async () => {
      await db.scenes.where("projectId").equals(projectId).delete();
      await db.prompts.where("projectId").equals(projectId).delete();
      await db.media_assets.where("projectId").equals(projectId).delete();
      await db.generations.where("projectId").equals(projectId).delete();
      await db.projects.delete(projectId);
    }
  );
}

export async function createScene(
  projectId: string,
  overrides?: Partial<Omit<SceneRecord, "id" | "projectId" | "createdAt" | "updatedAt">>
): Promise<SceneRecord> {
  const existingCount = await db.scenes
    .where("projectId")
    .equals(projectId)
    .count();
  const settings = await getOrInitSettings();
  const now = Date.now();

  const scene: SceneRecord = {
    id: createSafeId(),
    projectId,
    title: overrides?.title?.trim() || `ฉากที่ ${existingCount + 1}`,
    orderIndex: overrides?.orderIndex ?? existingCount,
    mode: overrides?.mode ?? "text-to-video",
    durationSeconds: overrides?.durationSeconds ?? settings.defaultDurationSeconds,
    aspectRatio: overrides?.aspectRatio ?? settings.defaultAspectRatio,
    resolution: overrides?.resolution ?? settings.defaultResolution,
    generateAudio: overrides?.generateAudio ?? false,
    stylePreset: overrides?.stylePreset ?? "cinematic",
    modelId: overrides?.modelId ?? "fal-hailuo-candidate",
    promptTh: overrides?.promptTh ?? "",
    promptEn: overrides?.promptEn ?? "",
    enhancedPromptEn: overrides?.enhancedPromptEn ?? "",
    negativePromptEn: overrides?.negativePromptEn ?? "",
    structure: overrides?.structure ?? { ...EMPTY_PROMPT_STRUCTURE },
    imageAssetId: overrides?.imageAssetId,
    notes: overrides?.notes ?? "",
    createdAt: now,
    updatedAt: now,
  };

  await db.scenes.add(scene);
  await db.projects.update(projectId, { updatedAt: now });
  return scene;
}

export async function updateScene(
  sceneId: string,
  patch: Partial<Omit<SceneRecord, "id" | "projectId" | "createdAt">>
): Promise<void> {
  const existing = await db.scenes.get(sceneId);
  if (!existing) return;
  const now = Date.now();
  await db.scenes.update(sceneId, { ...patch, updatedAt: now });
  await db.projects.update(existing.projectId, { updatedAt: now });
}

export async function duplicateScene(sceneId: string): Promise<SceneRecord | null> {
  const source = await db.scenes.get(sceneId);
  if (!source) return null;

  const existingCount = await db.scenes
    .where("projectId")
    .equals(source.projectId)
    .count();
  const now = Date.now();

  const copy: SceneRecord = {
    ...source,
    id: createSafeId(),
    title: `${source.title} (สำเนา)`,
    orderIndex: existingCount,
    structure: source.structure ? { ...source.structure } : { ...EMPTY_PROMPT_STRUCTURE },
    createdAt: now,
    updatedAt: now,
  };

  await db.scenes.add(copy);
  await db.projects.update(source.projectId, { updatedAt: now });
  return copy;
}

export async function deleteScene(sceneId: string): Promise<void> {
  const existing = await db.scenes.get(sceneId);
  if (!existing) return;
  await db.scenes.delete(sceneId);
  await db.projects.update(existing.projectId, { updatedAt: Date.now() });
}

export async function attachImageAssetToScene(params: {
  projectId: string;
  sceneId: string;
  file: Blob;
  name: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
}): Promise<MediaAssetRecord> {
  const now = Date.now();
  const asset: MediaAssetRecord = {
    id: createSafeId(),
    projectId: params.projectId,
    sceneId: params.sceneId,
    category: "original-image",
    name: params.name,
    mimeType: params.mimeType,
    sizeBytes: params.sizeBytes,
    width: params.width,
    height: params.height,
    blob: params.file,
    createdAt: now,
  };

  await db.media_assets.add(asset);
  await updateScene(params.sceneId, { imageAssetId: asset.id });
  return asset;
}

export async function removeImageFromScene(sceneId: string): Promise<void> {
  const scene = await db.scenes.get(sceneId);
  if (!scene) return;
  const previousAssetId = scene.imageAssetId;
  await updateScene(sceneId, { imageAssetId: undefined });
  if (previousAssetId) {
    const otherRefs = await db.scenes
      .filter((s) => s.id !== sceneId && s.imageAssetId === previousAssetId)
      .count();
    if (otherRefs === 0) {
      await db.media_assets.delete(previousAssetId);
    }
  }
}

export async function togglePromptFavorite(
  promptId: string,
  nextFavorite: boolean
): Promise<void> {
  await db.prompts.update(promptId, {
    isFavorite: nextFavorite,
    updatedAt: Date.now(),
  });
}

let initialProjectPromise: Promise<{
  projectId: string;
  sceneId: string;
} | null> | null = null;

export async function ensureInitialProjectAndScene(): Promise<{
  projectId: string;
  sceneId: string;
} | null> {
  if (initialProjectPromise) return initialProjectPromise;
  initialProjectPromise = (async () => {
    const existingCount = await db.projects.count();
    if (existingCount > 0) return null;
    const project = await createProject({
      name: "โปรเจกต์เริ่มต้น",
      description: "สร้างอัตโนมัติสำหรับเริ่มทำงานในสตูดิโอ",
      aspectRatio: "16:9",
    });
    const scene = await createScene(project.id, { title: "ฉากที่ 1" });
    return { projectId: project.id, sceneId: scene.id };
  })();
  try {
    return await initialProjectPromise;
  } finally {
    initialProjectPromise = null;
  }
}

const pendingSceneEnsure = new Map<string, Promise<SceneRecord | null>>();

export async function ensureProjectHasScene(
  projectId: string
): Promise<SceneRecord | null> {
  const inflight = pendingSceneEnsure.get(projectId);
  if (inflight) return inflight;

  const task = (async () => {
    const count = await db.scenes.where("projectId").equals(projectId).count();
    if (count > 0) return null;
    return createScene(projectId, { title: "ฉากที่ 1" });
  })();

  pendingSceneEnsure.set(projectId, task);
  try {
    return await task;
  } finally {
    pendingSceneEnsure.delete(projectId);
  }
}

export async function saveMotionPreset(input: {
  name: string;
  description?: string;
  settings: MotionLabSettings;
}): Promise<MotionPresetRecord> {
  const now = Date.now();
  const preset: MotionPresetRecord = {
    id: createSafeId(),
    name: input.name.trim(),
    description: input.description?.trim() ?? "",
    settings: structuredClone(input.settings),
    createdAt: now,
    updatedAt: now,
  };
  await db.motion_presets.add(preset);
  return preset;
}

export async function deleteMotionPreset(presetId: string): Promise<void> {
  await db.motion_presets.delete(presetId);
}

export async function createGenerationRecord(
  input: Omit<GenerationRecord, "id" | "createdAt" | "updatedAt">
): Promise<GenerationRecord> {
  const now = Date.now();
  const record: GenerationRecord = {
    ...input,
    id: createSafeId(),
    createdAt: now,
    updatedAt: now,
  };
  await db.generations.add(record);
  return record;
}

export async function updateGenerationRecord(
  id: string,
  patch: Partial<Omit<GenerationRecord, "id" | "createdAt">>
): Promise<void> {
  await db.generations.update(id, { ...patch, updatedAt: Date.now() });
}

export async function renameGenerationRecord(
  id: string,
  title: string
): Promise<void> {
  const trimmed = title.trim();
  if (!trimmed) return;
  await db.generations.update(id, { title: trimmed, updatedAt: Date.now() });
}

export async function deleteGenerationRecord(id: string): Promise<void> {
  await db.generations.delete(id);
}

export async function clearAllLocalData(): Promise<void> {
  await db.transaction(
    "rw",
    [
      db.projects,
      db.scenes,
      db.prompts,
      db.generations,
      db.media_assets,
      db.api_usage,
    ],
    async () => {
      await db.projects.clear();
      await db.scenes.clear();
      await db.prompts.clear();
      await db.generations.clear();
      await db.media_assets.clear();
      await db.api_usage.clear();
    }
  );
}

// ============================================================================
// Phase 1: Editor Projects & Audio Assets Helpers
// ============================================================================

export async function createEditorProject(input?: {
  name?: string;
  aspectRatio?: EditorAspectRatio;
}): Promise<EditorProject> {
  const now = Date.now();
  const count = await db.editorProjects.count();
  const project: EditorProject = {
    id: createSafeId(),
    name: input?.name?.trim() || `โปรเจกต์ตัดต่อ ${count + 1}`,
    aspectRatio: input?.aspectRatio ?? "16:9",
    shots: [],
    bgmTracks: [],
    createdAt: now,
    updatedAt: now,
  };
  await db.editorProjects.add(project);
  return project;
}

export async function updateEditorProject(
  projectId: string,
  patch: Partial<Omit<EditorProject, "id" | "createdAt">>
): Promise<void> {
  await db.editorProjects.update(projectId, {
    ...patch,
    updatedAt: Date.now(),
  });
}

export async function deleteEditorProject(projectId: string): Promise<void> {
  await db.editorProjects.delete(projectId);
}

let initialEditorProjectPromise: Promise<EditorProject | null> | null = null;

export async function ensureInitialEditorProject(): Promise<EditorProject | null> {
  if (initialEditorProjectPromise) return initialEditorProjectPromise;
  initialEditorProjectPromise = (async () => {
    const existing = await db.editorProjects
      .orderBy("updatedAt")
      .reverse()
      .first();
    if (existing) return existing;
    return createEditorProject({
      name: "โปรเจกต์ตัดต่อเริ่มต้น",
      aspectRatio: "16:9",
    });
  })();
  try {
    return await initialEditorProjectPromise;
  } finally {
    initialEditorProjectPromise = null;
  }
}

export async function createAudioAsset(input: {
  name: string;
  category: AudioAssetCategory;
  mimeType: string;
  durationSec: number;
  blob: Blob;
}): Promise<AudioAsset> {
  const asset: AudioAsset = {
    id: createSafeId(),
    name: input.name.trim() || "ไฟล์เสียงใหม่",
    category: input.category,
    mimeType: input.mimeType || input.blob.type || "audio/mpeg",
    durationSec: Number.isFinite(input.durationSec) && input.durationSec > 0 ? input.durationSec : 0,
    blob: input.blob,
    createdAt: Date.now(),
  };
  await db.audioAssets.add(asset);
  return asset;
}

export async function renameAudioAsset(
  assetId: string,
  newName: string
): Promise<void> {
  const trimmed = newName.trim();
  if (!trimmed) return;
  await db.audioAssets.update(assetId, { name: trimmed });
}

export async function updateAudioAssetCategory(
  assetId: string,
  category: AudioAssetCategory
): Promise<void> {
  await db.audioAssets.update(assetId, { category });
}

export async function deleteAudioAsset(assetId: string): Promise<void> {
  await db.audioAssets.delete(assetId);
}
