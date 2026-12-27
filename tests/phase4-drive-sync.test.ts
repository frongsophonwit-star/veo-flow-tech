import { describe, it, expect, beforeEach } from "vitest";
import {
  cacheDriveAccessToken,
  clearDriveAccessToken,
  DRIVE_TOKEN_STORAGE_KEY,
  DRIVE_TOKEN_TTL_MS,
  getCachedDriveAccessToken,
  isDriveTokenExpired,
} from "@/lib/drive/drive-auth";
import {
  buildDriveProjectFolderName,
  serializeProjectForDrive,
} from "@/lib/drive/drive-sync";
import type { AudioAsset, EditorProject } from "@/types/studio";

describe("Phase 4 — Google Drive OAuth Token Expiry & Cleanup", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it("caches Drive accessToken for 50 minutes and auto-clears once expired", () => {
    const startMs = 1_700_000_000_000;
    cacheDriveAccessToken("ya29.test-drive-token", startMs);

    // Valid at 49 minutes
    expect(
      getCachedDriveAccessToken(startMs + 49 * 60 * 1000)
    ).toBe("ya29.test-drive-token");

    // Expired at > 50 minutes -> must return null and remove from sessionStorage
    expect(
      isDriveTokenExpired(startMs + DRIVE_TOKEN_TTL_MS, startMs + 51 * 60 * 1000)
    ).toBe(true);
    expect(
      getCachedDriveAccessToken(startMs + 51 * 60 * 1000)
    ).toBeNull();
    expect(window.sessionStorage.getItem(DRIVE_TOKEN_STORAGE_KEY)).toBeNull();
  });

  it("clears cached token cleanly on sign-out", () => {
    cacheDriveAccessToken("ya29.active-token");
    expect(getCachedDriveAccessToken()).toBe("ya29.active-token");
    clearDriveAccessToken();
    expect(getCachedDriveAccessToken()).toBeNull();
  });
});

describe("Phase 4 — Project Serialization for Google Drive Backup", () => {
  it("strips Blob objects into a portable project.json manifest and maps shot/audio filenames accurately", () => {
    const videoBlob = new Blob(["fake-mp4-data"], { type: "video/mp4" });
    const imageBlob = new Blob(["fake-png-data"], { type: "image/png" });
    const voiceBlob = new Blob(["fake-mp3-data"], { type: "audio/mpeg" });
    const bgmBlob = new Blob(["fake-wav-data"], { type: "audio/wav" });
    const unusedAudioBlob = new Blob(["unused"], { type: "audio/mpeg" });

    const project: EditorProject = {
      id: "proj-123",
      name: "รีวิวสินค้า 2026",
      aspectRatio: "9:16",
      shots: [
        {
          id: "shot-1",
          order: 0,
          title: "ฉากเปิด",
          sourceType: "upload",
          mediaType: "video",
          videoBlob,
          durationSec: 8,
          trimStartSec: 0,
          trimEndSec: 8,
          volume: 1,
          muted: false,
          voiceAssetId: "aud-voice-1",
          voiceOffsetSec: 0.5,
          voiceVolume: 1,
        },
        {
          id: "shot-2",
          order: 1,
          title: "ภาพปิด",
          sourceType: "upload",
          mediaType: "image",
          imageBlob,
          durationSec: 4,
          trimStartSec: 0,
          trimEndSec: 4,
          volume: 0,
          muted: true,
          voiceOffsetSec: 0,
          voiceVolume: 1,
        },
      ],
      bgmTracks: [
        {
          id: "trk-1",
          audioAssetId: "aud-bgm-1",
          trackType: "bgm",
          startTimeSec: 0,
          trimStartSec: 0,
          trimEndSec: 12,
          volume: 0.4,
          muted: false,
          loop: true,
        },
      ],
      autoDucking: true,
      duckingLevel: 0.25,
      createdAt: 1000,
      updatedAt: 2000,
    };

    const audioAssets: AudioAsset[] = [
      {
        id: "aud-voice-1",
        name: "พากย์ไทย 1",
        category: "voice",
        mimeType: "audio/mpeg",
        durationSec: 5,
        blob: voiceBlob,
        createdAt: 1000,
      },
      {
        id: "aud-bgm-1",
        name: "เพลงพื้นหลัง",
        category: "bgm",
        mimeType: "audio/wav",
        durationSec: 12,
        blob: bgmBlob,
        createdAt: 1000,
      },
      {
        id: "aud-unused",
        name: "ไม่ได้ใช้",
        category: "sfx",
        mimeType: "audio/mpeg",
        durationSec: 1,
        blob: unusedAudioBlob,
        createdAt: 1000,
      },
    ];

    expect(buildDriveProjectFolderName(project.id)).toBe(
      "veoflow_project_proj-123"
    );

    const { manifest, filesToUpload } = serializeProjectForDrive(
      project,
      audioAssets
    );

    // JSON must be cleanly serializable without raw Blob fields
    const roundTripped = JSON.parse(JSON.stringify(manifest));
    expect(roundTripped.project.shots[0].videoBlob).toBeUndefined();
    expect(roundTripped.project.shots[1].imageBlob).toBeUndefined();
    expect(roundTripped.project.shots[0].driveMediaFileName).toBe("shot_shot-1.mp4");
    expect(roundTripped.project.shots[1].driveMediaFileName).toBe("shot_shot-2.png");

    // Only referenced audio assets are included (2 audio + 2 shots = 4 files)
    expect(manifest.audioAssets.map((a) => a.id)).toEqual([
      "aud-voice-1",
      "aud-bgm-1",
    ]);
    expect(filesToUpload.map((f) => f.fileName)).toEqual([
      "shot_shot-1.mp4",
      "shot_shot-2.png",
      "audio_aud-voice-1.mp3",
      "audio_aud-bgm-1.wav",
    ]);
  });
});
