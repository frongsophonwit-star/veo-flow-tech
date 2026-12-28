import type { AudioAsset } from "@/types/studio";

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
