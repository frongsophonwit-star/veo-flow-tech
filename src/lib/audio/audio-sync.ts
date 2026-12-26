import type { AudioAsset, EditorTrackAudio } from "@/types/studio";

export const AUDIO_DRIFT_THRESHOLD_SEC = 0.25;

/**
 * Determines whether an HTMLAudioElement needs to resync its `currentTime`
 * against the expected timeline position.
 *
 * Returns `false` when drift is strictly below `thresholdSec` (default 250ms)
 * so playback never stutters or drops out on every RAF / timeupdate tick.
 */
export function shouldResyncAudio(
  actualTimeSec: number,
  expectedTimeSec: number,
  thresholdSec: number = AUDIO_DRIFT_THRESHOLD_SEC
): boolean {
  if (!Number.isFinite(actualTimeSec) || !Number.isFinite(expectedTimeSec)) {
    return false;
  }
  const safeThreshold =
    Number.isFinite(thresholdSec) && thresholdSec > 0
      ? thresholdSec
      : AUDIO_DRIFT_THRESHOLD_SEC;
  return Math.abs(actualTimeSec - expectedTimeSec) >= safeThreshold;
}

/**
 * Strictly filters audio assets to VOICE recordings only,
 * ensuring BGM and SFX files never pollute the voiceover selector.
 */
export function filterVoiceAssetsOnly(assets: AudioAsset[]): AudioAsset[] {
  return assets.filter((a) => a.category === "voice");
}

/**
 * Computes the voiceover offset inside the active shot so recording at `currentTimeSec`
 * places the voiceover directly at the playhead on track A1.
 */
export function computeVoiceOffsetForShot(
  shotTimelineStartSec: number,
  currentTimeSec: number,
  shotEffectiveDurSec: number
): number {
  const rel = currentTimeSec - shotTimelineStartSec;
  if (!Number.isFinite(rel) || rel <= 0) return 0;
  const maxOffset = Math.max(0, shotEffectiveDurSec - 0.1);
  return Math.round(Math.min(rel, maxOffset) * 10) / 10;
}

/**
 * Checks whether a BGM track with the same `audioAssetId` is already placed
 * at the same start timestamp (within `toleranceSec`) to prevent accidental duplicates.
 */
export function isBgmAlreadyPlacedAtTime(
  tracks: EditorTrackAudio[],
  audioAssetId: string,
  startTimeSec: number,
  toleranceSec = 0.25
): boolean {
  return tracks.some(
    (tr) =>
      tr.audioAssetId === audioAssetId &&
      Math.abs(tr.startTimeSec - startTimeSec) <= toleranceSec
  );
}
