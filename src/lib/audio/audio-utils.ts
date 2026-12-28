import type { AudioAsset, EditorShot } from "@/types/studio";
import {
  isTrackSilencedByMixer,
  type EditorAudioMixerState,
} from "./mixer-state";

/**
 * Formats a normalized audio volume multiplier (0..2) into a clear, natural Thai label.
 * Never uses awkward words like "พุ่ง".
 */
export function formatThaiVolumeLabel(volume: number): string {
  const safe = Number.isFinite(volume) ? Math.max(0, volume) : 0;
  const pct = Math.round(safe * 100);
  if (pct <= 0) return "0% (ปิดเสียง)";
  if (pct === 100) return "100% (ปกติ)";
  if (pct > 100) return `${pct}% (เร่งเสียง)`;
  return `${pct}%`;
}

/**
 * Builds a deterministic deduplication key from (normalizedName, byteSize, roundedDurationSec).
 */
export function buildAudioDuplicateKey(params: {
  name: string;
  sizeBytes: number;
  durationSec: number;
}): string {
  const normalizedName = (params.name || "").trim().toLowerCase();
  const safeSize = Math.max(0, Math.round(params.sizeBytes || 0));
  const roundedDur = Math.max(
    0,
    Math.round((Number.isFinite(params.durationSec) ? params.durationSec : 0) * 10)
  );
  return `${normalizedName}::${safeSize}::${roundedDur}`;
}

/**
 * Finds an existing AudioAsset matching the same (name, byteSize, durationSec)
 * so repeated uploads or extractions reuse the existing library entry cleanly.
 */
export function findDuplicateAudioAsset(
  existingAssets: AudioAsset[],
  candidate: {
    name: string;
    sizeBytes: number;
    durationSec: number;
  }
): AudioAsset | null {
  const targetKey = buildAudioDuplicateKey(candidate);
  for (const asset of existingAssets) {
    const assetKey = buildAudioDuplicateKey({
      name: asset.name,
      sizeBytes: asset.blob?.size ?? 0,
      durationSec: asset.durationSec,
    });
    if (assetKey === targetKey) {
      return asset;
    }
  }
  return null;
}

export interface SmartAudioPlacementResult {
  startTimeSec: number;
  clampedToStart: boolean;
  noticeThai?: string;
}

/**
 * Smart audio placement guard:
 * If the user taps "+ วางที่หัวอ่าน" while playhead is within 0.5s of the end of the video,
 * automatically place the audio at 00:00 so it is immediately audible instead of stranded off-end.
 */
export function resolveSmartAudioStartTime(
  requestedStartSec: number,
  totalVideoDurationSec: number
): SmartAudioPlacementResult {
  const safeReq = Math.max(
    0,
    Number.isFinite(requestedStartSec) ? requestedStartSec : 0
  );
  const safeTotal = Math.max(
    0,
    Number.isFinite(totalVideoDurationSec) ? totalVideoDurationSec : 0
  );

  if (safeTotal > 0 && safeReq >= Math.max(0, safeTotal - 0.5)) {
    return {
      startTimeSec: 0,
      clampedToStart: true,
      noticeThai:
        "หัวอ่านอยู่ท้ายคลิป — วางเสียงที่ 00:00 ให้อัตโนมัติเพื่อให้ฟังได้ทันที",
    };
  }

  return {
    startTimeSec: Math.round(safeReq * 10) / 10,
    clampedToStart: false,
  };
}

/**
 * Infers a concise Thai source badge for imported/generated user audio assets
 * so files with shared prefixes (e.g., Screenrecorder-...) are easy to distinguish.
 */
export function inferAudioSourceBadgeThai(
  asset: Pick<AudioAsset, "name" | "category">
): string {
  const name = (asset.name || "").trim();
  if (name.startsWith("เสียง:") || name.startsWith("ดึงเสียง:")) {
    return "ดึงจากวิดีโอ";
  }
  if (name.startsWith("TTS:") || name.includes("พากย์ AI")) {
    return "TTS";
  }
  if (name.startsWith("เสียงพากย์ ช็อต") || name.includes("อัดพากย์")) {
    return "อัดสด";
  }
  return "อัปโหลด";
}

export interface ActiveVoiceDuckInterval {
  startSec: number;
  endSec: number;
}

/**
 * Computes Auto-Ducking voice intervals strictly from UNMUTED / ACTIVE voiceover clips.
 * Muted voice tracks (A1 mute, Solo exclusion, or voiceVolume <= 0) NEVER duck BGM.
 */
export function buildActiveVoiceDuckingIntervals(params: {
  items: {
    shot: Pick<EditorShot, "voiceAssetId" | "voiceOffsetSec" | "voiceVolume">;
    timelineStartSec: number;
    effectiveDurationSec: number;
  }[];
  audioMixer: EditorAudioMixerState;
  audioDurations?: Map<string, number>;
}): ActiveVoiceDuckInterval[] {
  if (isTrackSilencedByMixer("a1Voice", params.audioMixer)) {
    return [];
  }

  const intervals: ActiveVoiceDuckInterval[] = [];
  for (const item of params.items) {
    const { shot } = item;
    if (!shot.voiceAssetId) continue;
    const vol = Number.isFinite(shot.voiceVolume) ? shot.voiceVolume : 0;
    if (vol <= 0) continue;

    const startSec = Math.max(
      0,
      item.timelineStartSec + Math.max(0, shot.voiceOffsetSec || 0)
    );
    const durSec =
      params.audioDurations?.get(shot.voiceAssetId) ||
      item.effectiveDurationSec ||
      0.2;
    intervals.push({
      startSec,
      endSec: startSec + Math.max(0.2, durSec),
    });
  }
  return intervals;
}
