"use client";

import { db } from "@/lib/db/database";
import { clearDriveAccessToken } from "./drive-auth";
import type {
  AudioAsset,
  EditorProject,
  EditorShot,
} from "@/types/studio";

export const DRIVE_BACKUP_ROOT_FOLDER = "VEO FLOW Backups";
const DRIVE_FILES_ENDPOINT = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_ENDPOINT =
  "https://www.googleapis.com/upload/drive/v3/files";

export class DriveAuthExpiredError extends Error {
  constructor() {
    super("สิทธิ์เชื่อมต่อ Google Drive หมดอายุ กรุณากดเชื่อมต่อ Google Drive ใหม่อีกครั้ง");
    this.name = "DriveAuthExpiredError";
  }
}

export interface DriveBackupSummary {
  folderId: string;
  projectId: string;
  name: string;
  updatedAt: number;
}

export interface DriveMediaManifestEntry {
  kind: "shot-video" | "shot-image" | "audio";
  itemId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface DriveSerializedAudioMeta {
  id: string;
  name: string;
  category: AudioAsset["category"];
  mimeType: string;
  durationSec: number;
  createdAt: number;
  fileName: string;
}

export interface DriveProjectManifest {
  schemaVersion: 1;
  exportedAt: number;
  project: Omit<EditorProject, "shots"> & {
    shots: (Omit<EditorShot, "videoBlob" | "imageBlob"> & {
      driveMediaFileName?: string;
      driveMediaKind?: "shot-video" | "shot-image";
    })[];
  };
  audioAssets: DriveSerializedAudioMeta[];
  mediaManifest: DriveMediaManifestEntry[];
}

export interface DriveMediaUploadItem {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
}

export function buildDriveProjectFolderName(projectId: string): string {
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, "_");
  return `veoflow_project_${safeId}`;
}

function getExtensionFromMime(mimeType: string | undefined, fallback: string): string {
  const m = (mimeType || "").toLowerCase();
  if (m.includes("mp4") && m.includes("audio")) return "m4a";
  if (m.includes("mp4")) return "mp4";
  if (m.includes("webm")) return "webm";
  if (m.includes("quicktime") || m.includes("mov")) return "mov";
  if (m.includes("mpeg") || m.includes("mp3")) return "mp3";
  if (m.includes("wav")) return "wav";
  if (m.includes("ogg")) return "ogg";
  if (m.includes("png")) return "png";
  if (m.includes("jpeg") || m.includes("jpg")) return "jpg";
  if (m.includes("webp")) return "webp";
  return fallback;
}

/**
 * Pure serializer that strips raw Blob objects from an EditorProject and its
 * referenced AudioAssets into a clean JSON manifest + sequential upload list.
 */
export function serializeProjectForDrive(
  project: EditorProject,
  allAudioAssets: AudioAsset[],
  mediaBlobs?: Map<string, Blob>
): {
  manifest: DriveProjectManifest;
  filesToUpload: DriveMediaUploadItem[];
} {
  const filesToUpload: DriveMediaUploadItem[] = [];
  const mediaManifest: DriveMediaManifestEntry[] = [];

  const serializedShots = project.shots.map((shot) => {
    const { videoBlob, imageBlob, ...shotMeta } = shot;
    let chosenBlob: Blob | undefined;
    let kind: "shot-video" | "shot-image" | undefined;

    if (shot.mediaType === "image") {
      chosenBlob = imageBlob ?? (shot.mediaAssetId ? mediaBlobs?.get(shot.mediaAssetId) : undefined);
      if (chosenBlob) kind = "shot-image";
    } else {
      chosenBlob = videoBlob ?? (shot.mediaAssetId ? mediaBlobs?.get(shot.mediaAssetId) : undefined);
      if (chosenBlob) kind = "shot-video";
    }

    if (chosenBlob && kind) {
      const ext = getExtensionFromMime(
        chosenBlob.type,
        kind === "shot-image" ? "png" : "mp4"
      );
      const fileName = `shot_${shot.id}.${ext}`;
      const mimeType =
        chosenBlob.type || (kind === "shot-image" ? "image/png" : "video/mp4");

      filesToUpload.push({
        fileName,
        mimeType,
        sizeBytes: chosenBlob.size,
        blob: chosenBlob,
      });
      mediaManifest.push({
        kind,
        itemId: shot.id,
        fileName,
        mimeType,
        sizeBytes: chosenBlob.size,
      });

      return {
        ...shotMeta,
        driveMediaFileName: fileName,
        driveMediaKind: kind,
      };
    }

    return shotMeta;
  });

  // Collect only AudioAssets actually referenced by this project (shots voice + bgmTracks)
  const referencedAudioIds = new Set<string>();
  for (const shot of project.shots) {
    if (shot.voiceAssetId) referencedAudioIds.add(shot.voiceAssetId);
  }
  for (const tr of project.bgmTracks) {
    if (tr.audioAssetId) referencedAudioIds.add(tr.audioAssetId);
  }

  const audioMap = new Map(allAudioAssets.map((a) => [a.id, a]));
  const serializedAudio: DriveSerializedAudioMeta[] = [];

  for (const audioId of referencedAudioIds) {
    const asset = audioMap.get(audioId);
    if (!asset) continue;
    const ext = getExtensionFromMime(asset.mimeType, "mp3");
    const fileName = `audio_${asset.id}.${ext}`;
    const mimeType = asset.mimeType || "audio/mpeg";

    if (asset.blob && asset.blob.size > 0) {
      filesToUpload.push({
        fileName,
        mimeType,
        sizeBytes: asset.blob.size,
        blob: asset.blob,
      });
      mediaManifest.push({
        kind: "audio",
        itemId: asset.id,
        fileName,
        mimeType,
        sizeBytes: asset.blob.size,
      });
    }

    serializedAudio.push({
      id: asset.id,
      name: asset.name,
      category: asset.category,
      mimeType,
      durationSec: asset.durationSec,
      createdAt: asset.createdAt,
      fileName,
    });
  }

  const manifest: DriveProjectManifest = {
    schemaVersion: 1,
    exportedAt: Date.now(),
    project: {
      id: project.id,
      name: project.name,
      aspectRatio: project.aspectRatio,
      bgmTracks: project.bgmTracks,
      autoDucking: project.autoDucking,
      duckingLevel: project.duckingLevel,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      shots: serializedShots,
    },
    audioAssets: serializedAudio,
    mediaManifest,
  };

  return { manifest, filesToUpload };
}

async function driveFetch(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearDriveAccessToken();
    throw new DriveAuthExpiredError();
  }
  return res;
}

interface DriveFileItem {
  id: string;
  name: string;
  size?: string;
  modifiedTime?: string;
  appProperties?: Record<string, string>;
}

async function findFolderByName(
  name: string,
  parentId: string | null,
  accessToken: string
): Promise<DriveFileItem | null> {
  const escaped = name.replace(/'/g, "\\'");
  const parentClause = parentId ? ` and '${parentId}' in parents` : "";
  const q = `mimeType = 'application/vnd.google-apps.folder' and name = '${escaped}' and trashed = false${parentClause}`;
  const url = `${DRIVE_FILES_ENDPOINT}?q=${encodeURIComponent(q)}&fields=files(id,name,modifiedTime,appProperties)&pageSize=5`;

  const res = await driveFetch(url, accessToken);
  if (!res.ok) {
    throw new Error("ไม่สามารถค้นหาโฟลเดอร์บน Google Drive ได้");
  }
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files?.[0] ?? null;
}

async function createDriveFolder(
  name: string,
  parentId: string | null,
  appProperties: Record<string, string> | undefined,
  accessToken: string
): Promise<DriveFileItem> {
  const body: Record<string, unknown> = {
    name,
    mimeType: "application/vnd.google-apps.folder",
  };
  if (parentId) body.parents = [parentId];
  if (appProperties) body.appProperties = appProperties;

  const res = await driveFetch(
    `${DRIVE_FILES_ENDPOINT}?fields=id,name,modifiedTime,appProperties`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
  if (!res.ok) {
    throw new Error("ไม่สามารถสร้างโฟลเดอร์สำรองบน Google Drive ได้");
  }
  return (await res.json()) as DriveFileItem;
}

async function updateFolderMetadata(
  folderId: string,
  appProperties: Record<string, string>,
  accessToken: string
): Promise<void> {
  await driveFetch(`${DRIVE_FILES_ENDPOINT}/${folderId}`, accessToken, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ appProperties }),
  });
}

async function listFilesInFolder(
  folderId: string,
  accessToken: string
): Promise<DriveFileItem[]> {
  const q = `'${folderId}' in parents and trashed = false`;
  const url = `${DRIVE_FILES_ENDPOINT}?q=${encodeURIComponent(q)}&fields=files(id,name,size,modifiedTime,appProperties)&pageSize=200`;
  const res = await driveFetch(url, accessToken);
  if (!res.ok) {
    throw new Error("ไม่สามารถอ่านรายการไฟล์ในโฟลเดอร์ Google Drive ได้");
  }
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files ?? [];
}

async function uploadOrUpdateFile(params: {
  folderId: string;
  fileName: string;
  mimeType: string;
  blob: Blob;
  existingFileId?: string;
  accessToken: string;
}): Promise<void> {
  if (params.existingFileId) {
    const res = await driveFetch(
      `${DRIVE_UPLOAD_ENDPOINT}/${params.existingFileId}?uploadType=media`,
      params.accessToken,
      {
        method: "PATCH",
        headers: { "Content-Type": params.mimeType },
        body: params.blob,
      }
    );
    if (!res.ok) {
      throw new Error(`อัปเดตไฟล์ ${params.fileName} บน Google Drive ไม่สำเร็จ`);
    }
    return;
  }

  // Create new file via multipart/related upload (metadata + binary Blob)
  const boundary = `veoflow_boundary_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const metadata = JSON.stringify({
    name: params.fileName,
    parents: [params.folderId],
  });

  const multipartBody = new Blob(
    [
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
      `--${boundary}\r\nContent-Type: ${params.mimeType}\r\n\r\n`,
      params.blob,
      `\r\n--${boundary}--`,
    ],
    { type: `multipart/related; boundary=${boundary}` }
  );

  const res = await driveFetch(
    `${DRIVE_UPLOAD_ENDPOINT}?uploadType=multipart`,
    params.accessToken,
    {
      method: "POST",
      headers: {
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );
  if (!res.ok) {
    throw new Error(`อัปโหลดไฟล์ ${params.fileName} ไปยัง Google Drive ไม่สำเร็จ`);
  }
}

/**
 * 1. Backs up a local Dexie EditorProject & its media blobs sequentially to
 * `VEO FLOW Backups/veoflow_project_<id>` in the user's personal Google Drive.
 */
export async function backupProjectToDrive(
  projectId: string,
  accessToken: string,
  onProgress?: (pct: number, stageThai: string) => void
): Promise<{ folderId: string; uploadedCount: number; skippedCount: number }> {
  onProgress?.(5, "กำลังเตรียมข้อมูลโปรเจกต์...");

  const project = await db.editorProjects.get(projectId);
  if (!project) {
    throw new Error("ไม่พบโปรเจกต์ตัดต่อในเครื่องสำหรับสำรองข้อมูล");
  }

  const allAudioAssets = await db.audioAssets.toArray();
  const mediaAssetIds = project.shots
    .map((s) => s.mediaAssetId)
    .filter((id): id is string => Boolean(id));
  const mediaBlobs = new Map<string, Blob>();
  for (const assetId of mediaAssetIds) {
    const rec = await db.media_assets.get(assetId);
    if (rec?.blob) mediaBlobs.set(assetId, rec.blob);
  }

  const { manifest, filesToUpload } = serializeProjectForDrive(
    project,
    allAudioAssets,
    mediaBlobs
  );

  onProgress?.(12, "กำลังเชื่อมต่อโฟลเดอร์ VEO FLOW Backups...");
  let rootFolder = await findFolderByName(
    DRIVE_BACKUP_ROOT_FOLDER,
    null,
    accessToken
  );
  if (!rootFolder) {
    rootFolder = await createDriveFolder(
      DRIVE_BACKUP_ROOT_FOLDER,
      null,
      undefined,
      accessToken
    );
  }

  const subFolderName = buildDriveProjectFolderName(project.id);
  const appProps = {
    veoflowProjectId: project.id,
    projectName: project.name.slice(0, 100),
    updatedAt: String(Date.now()),
  };

  let projectFolder = await findFolderByName(
    subFolderName,
    rootFolder.id,
    accessToken
  );
  if (!projectFolder) {
    projectFolder = await createDriveFolder(
      subFolderName,
      rootFolder.id,
      appProps,
      accessToken
    );
  } else {
    await updateFolderMetadata(projectFolder.id, appProps, accessToken);
  }

  const existingFiles = await listFilesInFolder(projectFolder.id, accessToken);
  const existingByName = new Map(existingFiles.map((f) => [f.name, f]));

  const totalSteps = filesToUpload.length + 1;
  let uploadedCount = 0;
  let skippedCount = 0;

  // Upload media files strictly sequentially (1 at a time)
  for (let i = 0; i < filesToUpload.length; i += 1) {
    const item = filesToUpload[i];
    const existing = existingByName.get(item.fileName);
    const stepIdx = i + 1;
    const pct = Math.min(90, Math.round(18 + (stepIdx / totalSteps) * 72));

    if (existing && Number(existing.size) === item.sizeBytes) {
      skippedCount += 1;
      onProgress?.(
        pct,
        `ข้ามไฟล์ที่มีอยู่แล้ว (${stepIdx}/${totalSteps})...`
      );
      continue;
    }

    onProgress?.(
      pct,
      `กำลังอัปโหลดไฟล์ ${stepIdx}/${totalSteps}...`
    );
    await uploadOrUpdateFile({
      folderId: projectFolder.id,
      fileName: item.fileName,
      mimeType: item.mimeType,
      blob: item.blob,
      existingFileId: existing?.id,
      accessToken,
    });
    uploadedCount += 1;
  }

  // Upload project.json manifest last so a backup is always complete
  onProgress?.(
    94,
    `กำลังบันทึกไฟล์โปรเจกต์ (${totalSteps}/${totalSteps})...`
  );
  const manifestBlob = new Blob([JSON.stringify(manifest)], {
    type: "application/json",
  });
  await uploadOrUpdateFile({
    folderId: projectFolder.id,
    fileName: "project.json",
    mimeType: "application/json",
    blob: manifestBlob,
    existingFileId: existingByName.get("project.json")?.id,
    accessToken,
  });
  uploadedCount += 1;

  onProgress?.(100, "สำรองโปรเจกต์ลง Google Drive เรียบร้อยแล้ว");
  return { folderId: projectFolder.id, uploadedCount, skippedCount };
}

/**
 * 2. Lists all backed-up projects inside `VEO FLOW Backups` sorted by modifiedTime desc.
 */
export async function listDriveBackups(
  accessToken: string
): Promise<DriveBackupSummary[]> {
  const rootFolder = await findFolderByName(
    DRIVE_BACKUP_ROOT_FOLDER,
    null,
    accessToken
  );
  if (!rootFolder) return [];

  const q = `'${rootFolder.id}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const url = `${DRIVE_FILES_ENDPOINT}?q=${encodeURIComponent(q)}&orderBy=modifiedTime%20desc&fields=files(id,name,modifiedTime,appProperties)&pageSize=50`;

  const res = await driveFetch(url, accessToken);
  if (!res.ok) {
    throw new Error("ไม่สามารถโหลดรายการสำรองจาก Google Drive ได้");
  }
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return (data.files ?? []).map((folder) => {
    const props = folder.appProperties ?? {};
    const projectId =
      props.veoflowProjectId ||
      folder.name.replace(/^veoflow_project_/, "");
    const name = props.projectName || folder.name;
    const updatedAt =
      Number(props.updatedAt) ||
      (folder.modifiedTime ? Date.parse(folder.modifiedTime) : Date.now());

    return {
      folderId: folder.id,
      projectId,
      name,
      updatedAt: Number.isFinite(updatedAt) ? updatedAt : Date.now(),
    };
  });
}

/**
 * 3. Downloads `project.json` and all media blobs sequentially from a Drive backup folder
 * and restores them cleanly into local Dexie (`audioAssets` + `editorProjects`).
 */
export async function restoreProjectFromDrive(
  folderId: string,
  accessToken: string,
  onProgress?: (pct: number, stageThai: string) => void
): Promise<EditorProject> {
  onProgress?.(6, "กำลังอ่านข้อมูลสำรองจาก Google Drive...");
  const files = await listFilesInFolder(folderId, accessToken);
  const byName = new Map(files.map((f) => [f.name, f]));

  const manifestFile = byName.get("project.json");
  if (!manifestFile) {
    throw new Error("ไม่พบไฟล์ project.json ในโฟลเดอร์สำรองนี้");
  }

  const manifestRes = await driveFetch(
    `${DRIVE_FILES_ENDPOINT}/${manifestFile.id}?alt=media`,
    accessToken
  );
  if (!manifestRes.ok) {
    throw new Error("ไม่สามารถดาวน์โหลดไฟล์ข้อมูลโปรเจกต์ได้");
  }
  const manifest = (await manifestRes.json()) as DriveProjectManifest;

  const mediaList = manifest.mediaManifest ?? [];
  const downloadedBlobs = new Map<string, Blob>();

  // Download all media blobs strictly sequentially (1 at a time)
  for (let i = 0; i < mediaList.length; i += 1) {
    const entry = mediaList[i];
    const driveFile = byName.get(entry.fileName);
    const pct = Math.min(
      88,
      Math.round(15 + ((i + 1) / Math.max(1, mediaList.length)) * 73)
    );
    onProgress?.(
      pct,
      `กำลังดาวน์โหลดไฟล์ ${i + 1}/${mediaList.length}...`
    );

    if (!driveFile) continue;
    const mediaRes = await driveFetch(
      `${DRIVE_FILES_ENDPOINT}/${driveFile.id}?alt=media`,
      accessToken
    );
    if (!mediaRes.ok) continue;

    const rawBlob = await mediaRes.blob();
    const typedBlob =
      rawBlob.type || !entry.mimeType
        ? rawBlob
        : new Blob([rawBlob], { type: entry.mimeType });
    downloadedBlobs.set(entry.fileName, typedBlob);
  }

  onProgress?.(92, "กำลังบันทึกลงฐานข้อมูลในเครื่อง...");

  // Restore AudioAssets into Dexie
  for (const audioMeta of manifest.audioAssets ?? []) {
    const blob = downloadedBlobs.get(audioMeta.fileName);
    if (!blob) continue;
    const restoredAsset: AudioAsset = {
      id: audioMeta.id,
      name: audioMeta.name,
      category: audioMeta.category,
      mimeType: audioMeta.mimeType,
      durationSec: audioMeta.durationSec,
      blob,
      createdAt: audioMeta.createdAt,
    };
    await db.audioAssets.put(restoredAsset);
  }

  // Reconstruct EditorShots with real Blobs
  const restoredShots: EditorShot[] = manifest.project.shots.map((shotMeta) => {
    const { driveMediaFileName, driveMediaKind, ...baseShot } = shotMeta;
    const blob = driveMediaFileName
      ? downloadedBlobs.get(driveMediaFileName)
      : undefined;

    if (blob && driveMediaKind === "shot-image") {
      return { ...baseShot, imageBlob: blob };
    }
    if (blob && driveMediaKind === "shot-video") {
      return { ...baseShot, videoBlob: blob };
    }
    return baseShot;
  });

  const restoredProject: EditorProject = {
    id: manifest.project.id,
    name: manifest.project.name,
    aspectRatio: manifest.project.aspectRatio,
    shots: restoredShots,
    bgmTracks: manifest.project.bgmTracks ?? [],
    autoDucking: manifest.project.autoDucking,
    duckingLevel: manifest.project.duckingLevel,
    createdAt: manifest.project.createdAt,
    updatedAt: Date.now(),
  };

  await db.editorProjects.put(restoredProject);
  onProgress?.(100, "ดึงโปรเจกต์ลงเครื่องเรียบร้อยแล้ว");
  return restoredProject;
}

/**
 * 4. Deletes a backup project folder cleanly from Google Drive.
 */
export async function deleteDriveBackup(
  folderId: string,
  accessToken: string
): Promise<void> {
  const res = await driveFetch(
    `${DRIVE_FILES_ENDPOINT}/${folderId}`,
    accessToken,
    { method: "DELETE" }
  );
  if (!res.ok && res.status !== 204 && res.status !== 404) {
    throw new Error("ไม่สามารถลบข้อมูลสำรองบน Google Drive ได้");
  }
}
