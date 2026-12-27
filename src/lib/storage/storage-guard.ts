"use client";

import { db } from "@/lib/db/database";

export interface StorageUsageSummary {
  supported: boolean;
  usageBytes: number;
  quotaBytes: number;
  usageMb: number;
  quotaMb: number;
  percentUsed: number;
  labelThai: string;
}

export async function estimateDeviceStorage(): Promise<StorageUsageSummary> {
  if (
    typeof navigator === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.estimate !== "function"
  ) {
    return {
      supported: false,
      usageBytes: 0,
      quotaBytes: 0,
      usageMb: 0,
      quotaMb: 0,
      percentUsed: 0,
      labelThai: "ไม่รองรับการตรวจสอบพื้นที่อัตโนมัติ",
    };
  }

  try {
    const est = await navigator.storage.estimate();
    const usageBytes = est.usage ?? 0;
    const quotaBytes = est.quota ?? 0;
    const usageMb = Math.round((usageBytes / (1024 * 1024)) * 10) / 10;
    const quotaMb = Math.round((quotaBytes / (1024 * 1024)) * 10) / 10;
    const percentUsed =
      quotaBytes > 0 ? Math.min(100, Math.round((usageBytes / quotaBytes) * 100)) : 0;

    return {
      supported: true,
      usageBytes,
      quotaBytes,
      usageMb,
      quotaMb,
      percentUsed,
      labelThai: `ใช้พื้นที่ในเครื่อง ~${usageMb.toFixed(usageMb < 10 ? 1 : 0)} MB`,
    };
  } catch {
    return {
      supported: false,
      usageBytes: 0,
      quotaBytes: 0,
      usageMb: 0,
      quotaMb: 0,
      percentUsed: 0,
      labelThai: "ไม่สามารถตรวจสอบพื้นที่ในเครื่องได้",
    };
  }
}

export interface OrphanCleanupResult {
  removedAudioAssets: number;
  removedMediaAssets: number;
  totalRemoved: number;
  messageThai: string;
}

/**
 * Safely deletes ONLY orphaned `audioAssets` and `media_assets` blobs
 * that are NOT referenced by any EditorProject, Scene, or Generation in Dexie.
 * Never wipes active projects.
 */
export async function cleanupOrphanedLocalFiles(): Promise<OrphanCleanupResult> {
  const [editorProjects, scenes, generations, allAudio, allMedia] =
    await Promise.all([
      db.editorProjects.toArray(),
      db.scenes.toArray(),
      db.generations.toArray(),
      db.audioAssets.toArray(),
      db.media_assets.toArray(),
    ]);

  const referencedAudioIds = new Set<string>();
  const referencedMediaIds = new Set<string>();

  for (const proj of editorProjects) {
    for (const shot of proj.shots ?? []) {
      if (shot.voiceAssetId) referencedAudioIds.add(shot.voiceAssetId);
      if (shot.mediaAssetId) referencedMediaIds.add(shot.mediaAssetId);
    }
    for (const tr of proj.bgmTracks ?? []) {
      if (tr.audioAssetId) referencedAudioIds.add(tr.audioAssetId);
    }
  }

  for (const sc of scenes) {
    if (sc.imageAssetId) referencedMediaIds.add(sc.imageAssetId);
    if (sc.assetId) referencedMediaIds.add(sc.assetId);
  }

  for (const gen of generations) {
    if (gen.outputAssetId) referencedMediaIds.add(gen.outputAssetId);
  }

  const orphanAudioIds = allAudio
    .filter((a) => !referencedAudioIds.has(a.id))
    .map((a) => a.id);

  const orphanMediaIds = allMedia
    .filter((m) => !referencedMediaIds.has(m.id))
    .map((m) => m.id);

  if (orphanAudioIds.length > 0) {
    await db.audioAssets.bulkDelete(orphanAudioIds);
  }
  if (orphanMediaIds.length > 0) {
    await db.media_assets.bulkDelete(orphanMediaIds);
  }

  const totalRemoved = orphanAudioIds.length + orphanMediaIds.length;
  const messageThai =
    totalRemoved > 0
      ? `ล้างไฟล์ชั่วคราวที่ไม่ใช้แล้ว ${totalRemoved} รายการ (โปรเจกต์ทั้งหมดยังคงอยู่)`
      : "ไม่พบไฟล์ชั่วคราวค้างที่ไม่ได้ใช้งาน";

  return {
    removedAudioAssets: orphanAudioIds.length,
    removedMediaAssets: orphanMediaIds.length,
    totalRemoved,
    messageThai,
  };
}
