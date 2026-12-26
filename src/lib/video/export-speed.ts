import type { ExportFps, ExportResolution } from "@/lib/auth/entitlements";
import type { EditorProject, EditorShot, ShotFrameFit } from "@/types/studio";
import {
  getShotBrightness,
  getShotContrast,
  getShotFilterPreset,
  getShotSaturation,
  getShotTransitionOut,
  mapTransitionToFfmpegXfade,
} from "./effects";
import { getShotSpeed } from "./media-helpers";

export type RenderResolution = "540p" | ExportResolution;

export const FAST_X264_PARAMS =
  "no-cabac=1:ref=1:me=dia:subme=0:trellis=0:aq-mode=0";

/**
 * Checks whether a project qualifies for True Zero-Reencode Fast-Path (`-c:v copy`).
 * Returns true when all clips are compatible video clips with no visual filters,
 * no transitions, no subtitles, no speed changes, no watermark, and no trim edits
 * (unless `preferStreamCopy` is explicitly requested).
 */
export function canUseStreamCopy(
  project: EditorProject,
  options?: { watermarkText?: string | null; preferStreamCopy?: boolean }
): boolean {
  if (!project.shots || project.shots.length === 0) return false;
  if (options?.watermarkText && options.watermarkText.trim().length > 0) {
    return false;
  }

  for (let i = 0; i < project.shots.length; i += 1) {
    const shot = project.shots[i];
    if (shot.mediaType === "image") return false;
    if (getShotTransitionOut(shot) !== "none") return false;
    if (getShotFilterPreset(shot) !== "none") return false;
    if (Math.abs(getShotBrightness(shot)) > 0.001) return false;
    if (Math.abs(getShotContrast(shot) - 1) > 0.001) return false;
    if (Math.abs(getShotSaturation(shot) - 1) > 0.001) return false;
    if (shot.textOverlay?.text?.trim()) return false;
    if (Math.abs(getShotSpeed(shot) - 1) > 0.001) return false;
    if (shot.frameFit && shot.frameFit !== "contain") return false;

    const isTrimmed =
      shot.trimStartSec > 0.05 ||
      (shot.durationSec > 0 &&
        Math.abs(shot.trimEndSec - shot.durationSec) > 0.15);
    if (isTrimmed && !options?.preferStreamCopy) {
      return false;
    }
  }

  return true;
}

/**
 * Builds a fast scaling filter using `flags=fast_bilinear` (skipping redundant scaling
 * when source dimensions already match target dimensions).
 */
export function buildFastScaleFilter(params: {
  width: number;
  height: number;
  frameFit?: ShotFrameFit;
  sourceWidth?: number;
  sourceHeight?: number;
}): string {
  const { width, height, frameFit = "contain", sourceWidth, sourceHeight } =
    params;

  if (
    sourceWidth &&
    sourceHeight &&
    sourceWidth === width &&
    sourceHeight === height &&
    frameFit !== "blur-bg"
  ) {
    return "setsar=1";
  }

  if (frameFit === "cover") {
    return `scale=${width}:${height}:force_original_aspect_ratio=increase:flags=fast_bilinear,crop=${width}:${height},setsar=1`;
  }

  return `scale=${width}:${height}:force_original_aspect_ratio=decrease:flags=fast_bilinear,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black,setsar=1`;
}

/**
 * Builds optimized libx264 encoding arguments for single-thread FFmpeg.wasm.
 */
export function buildFastVideoEncodeArgs(params: {
  fps: ExportFps;
  fastMode?: boolean;
}): string[] {
  const args: string[] = [
    "-r",
    String(params.fps),
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
  ];
  if (params.fastMode) {
    args.push("-crf", "28", "-x264-params", FAST_X264_PARAMS);
  }
  args.push("-pix_fmt", "yuv420p");
  return args;
}

/**
 * Inspects adjacent clip seams to determine whether any animated xfade stage is needed.
 * Hard-cut (`none`) seams NEVER trigger an xfade filter stage.
 */
export function inspectXfadeSeams(shots: EditorShot[]): {
  hasAnyXfade: boolean;
  xfadeSeamIndices: number[];
} {
  const xfadeSeamIndices: number[] = [];
  for (let i = 0; i < shots.length - 1; i += 1) {
    const trans = getShotTransitionOut(shots[i]);
    if (mapTransitionToFfmpegXfade(trans) !== null) {
      xfadeSeamIndices.push(i);
    }
  }
  return {
    hasAnyXfade: xfadeSeamIndices.length > 0,
    xfadeSeamIndices,
  };
}
