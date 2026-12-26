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
