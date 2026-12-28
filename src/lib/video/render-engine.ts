"use client";

import type { FFmpeg } from "@ffmpeg/ffmpeg";
import type { ExportFps } from "@/lib/auth/entitlements";
import type { EditorAspectRatio, EditorProject, EditorShot } from "@/types/studio";
import {
  buildFastScaleFilter,
  buildFastVideoEncodeArgs,
  buildPairwiseMergePlan,
  buildSegmentConcatArgs,
  canUseStreamCopy,
  inspectXfadeSeams,
  isWasmOomError,
  type RenderResolution,
} from "./export-speed";
import {
  computeTimelineLayout,
  getShotSourceDuration,
  getShotSpeed,
} from "./media-helpers";
import {
  buildFfmpegColorFilters,
  getShotAudioFadeIn,
  getShotAudioFadeOut,
  getShotTransitionDuration,
  getShotTransitionOut,
  mapTransitionToFfmpegXfade,
} from "./effects";
import { renderTextOverlayToPngBytes } from "./text-overlay-canvas";
import {
  DEFAULT_AUDIO_MIXER_STATE,
  isTrackSilencedByMixer,
  type EditorAudioMixerState,
} from "@/lib/audio/mixer-state";
import { buildActiveVoiceDuckingIntervals } from "@/lib/audio/audio-utils";
import {
  buildFinalAudioMixArgs,
  buildSilentClipInputArgs,
  type AudioOverlayMixSpec,
} from "./ffmpeg-audio-builder";

export interface RenderProjectOptions {
  resolution: RenderResolution;
  fps: ExportFps;
  watermarkText?: string | null;
  preferStreamCopy?: boolean;
  fastMode?: boolean;
  audioMixer?: EditorAudioMixerState;
  onProgress?: (percent: number, stage: string) => void;
  signal?: AbortSignal;
}

export interface RenderProjectInput {
  project: EditorProject;
  audioBlobs: Map<string, Blob>;
  audioDurations?: Map<string, number>;
  mediaBlobs?: Map<string, Blob>;
}

export interface VoiceDuckingInterval {
  startSec: number;
  endSec: number;
}

/**
 * Builds a deterministic FFmpeg volume expression that attenuates BGM
 * during active voiceover intervals without relying on sidechaincompress.
 */
export function buildAutoDuckingVolumeFilter(
  intervals: VoiceDuckingInterval[],
  duckingLevel: number
): string | null {
  if (intervals.length === 0) return null;
  const clampedLevel = Math.min(0.5, Math.max(0.1, duckingLevel));
  const cond = intervals
    .map(
      (iv) =>
        `between(t,${Math.max(0, iv.startSec).toFixed(2)},${Math.max(
          iv.startSec + 0.05,
          iv.endSec
        ).toFixed(2)})`
    )
    .join("+");
  return `volume='if(${cond},${clampedLevel.toFixed(2)},1)':eval=frame`;
}

const RESOLUTION_DIMENSIONS: Record<
  EditorAspectRatio,
  Record<RenderResolution, { width: number; height: number }>
> = {
  "16:9": {
    "540p": { width: 960, height: 540 },
    "720p": { width: 1280, height: 720 },
    "1080p": { width: 1920, height: 1080 },
    "4k": { width: 3840, height: 2160 },
  },
  "9:16": {
    "540p": { width: 540, height: 960 },
    "720p": { width: 720, height: 1280 },
    "1080p": { width: 1080, height: 1920 },
    "4k": { width: 2160, height: 3840 },
  },
};

function getExtensionFromMime(mimeType: string | undefined, fallback: string): string {
  const mime = (mimeType || "").toLowerCase();
  if (mime.includes("png")) return "png";
  if (mime.includes("jpeg") || mime.includes("jpg")) return "jpg";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("webm")) return "webm";
  if (mime.includes("mp4")) return "mp4";
  if (mime.includes("wav")) return "wav";
  if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
  if (mime.includes("m4a") || mime.includes("aac")) return "m4a";
  if (mime.includes("ogg")) return "ogg";
  return fallback;
}

function assertNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("ยกเลิกการเรนเดอร์โดยผู้ใช้", "AbortError");
  }
}

/**
 * Renders a sleek semi-transparent Thai watermark pill onto an offscreen HTML5 Canvas
 * and exports PNG bytes for FFmpeg `overlay=W-w-24:H-h-24`.
 * Avoids FFmpeg.wasm `drawtext` missing-font failures completely.
 */
export async function createWatermarkPng(
  text: string,
  videoWidth: number,
  videoHeight: number
): Promise<Uint8Array | null> {
  const clean = text.trim();
  if (!clean) return null;

  const baseDim = Math.min(videoWidth, videoHeight);
  const fontPx = Math.max(16, Math.round(baseDim * 0.028));
  const padX = Math.round(fontPx * 0.75);
  const padY = Math.round(fontPx * 0.42);

  const measureCanvas = document.createElement("canvas");
  const mCtx = measureCanvas.getContext("2d");
  if (!mCtx) return null;

  const fontSpec = `600 ${fontPx}px "Noto Sans Thai", "Inter", system-ui, sans-serif`;
  mCtx.font = fontSpec;
  const textWidth = Math.ceil(mCtx.measureText(clean).width);

  const pillW = Math.min(videoWidth - 48, textWidth + padX * 2);
  const pillH = Math.ceil(fontPx * 1.4 + padY * 2);
  const radius = Math.round(pillH * 0.42);

  const canvas = document.createElement("canvas");
  canvas.width = pillW;
  canvas.height = pillH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, pillW, pillH);

  // Translucent dark pill (~0.68 opacity)
  ctx.fillStyle = "rgba(10, 14, 22, 0.68)";
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(pillW - radius, 0);
  ctx.quadraticCurveTo(pillW, 0, pillW, radius);
  ctx.lineTo(pillW, pillH - radius);
  ctx.quadraticCurveTo(pillW, pillH, pillW - radius, pillH);
  ctx.lineTo(radius, pillH);
  ctx.quadraticCurveTo(0, pillH, 0, pillH - radius);
  ctx.lineTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = Math.max(1, Math.round(fontPx * 0.06));
  ctx.stroke();

  ctx.font = fontSpec;
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(clean, Math.round(pillW / 2), Math.round(pillH / 2));

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), "image/png");
  });
  if (!blob) return null;
  return new Uint8Array(await blob.arrayBuffer());
}

function toThaiRenderError(error: unknown): Error {
  if (error instanceof DOMException && error.name === "AbortError") {
    return new Error("ยกเลิกการเรนเดอร์วิดีโอแล้ว");
  }
  if (error instanceof Error) {
    const msg = error.message || "";
    if (msg.includes("ยกเลิก")) return error;
    if (msg.includes("memory") || msg.includes("OOM") || msg.includes("allocation")) {
      return new Error(
        "หน่วยความจำเบราว์เซอร์ไม่เพียงพอสำหรับความละเอียดนี้ กรุณาลองลดความละเอียดเป็น 720p หรือ 1080p"
      );
    }
    if (msg.includes("fetch") || msg.includes("Failed to fetch")) {
      return new Error(
        "ไม่สามารถโหลดไฟล์วิดีโอหรือ FFmpeg Core ได้ กรุณาตรวจสอบว่าไฟล์สื่อยังใช้งานได้และลองใหม่อีกครั้ง"
      );
    }
    return new Error(`เกิดข้อผิดพลาดระหว่างเรนเดอร์วิดีโอ: ${msg}`);
  }
  return new Error("เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุระหว่างเรนเดอร์วิดีโอ");
}

class LocalVideoRenderEngine {
  private ffmpeg: FFmpeg | null = null;
  private loadingPromise: Promise<FFmpeg> | null = null;

  private async ensureLoaded(
    onProgress?: (percent: number, stage: string) => void,
    signal?: AbortSignal
  ): Promise<FFmpeg> {
    assertNotAborted(signal);
    if (this.ffmpeg && this.ffmpeg.loaded) {
      return this.ffmpeg;
    }

    if (this.loadingPromise) {
      return this.loadingPromise;
    }

    this.loadingPromise = (async () => {
      onProgress?.(3, "กำลังโหลดเอนจิน FFmpeg (โหมดทำงานในเครื่อง)...");
      const [{ FFmpeg: FFmpegClass }, { toBlobURL }] = await Promise.all([
        import("@ffmpeg/ffmpeg"),
        import("@ffmpeg/util"),
      ]);

      assertNotAborted(signal);

      const instance = new FFmpegClass();
      const baseOrigin = window.location.origin;

      const coreURL = await toBlobURL(
        `${baseOrigin}/ffmpeg/ffmpeg-core.js`,
        "text/javascript"
      );
      const wasmURL = await toBlobURL(
        `${baseOrigin}/ffmpeg/ffmpeg-core.wasm`,
        "application/wasm"
      );

      try {
        await instance.load({ coreURL, wasmURL }, { signal });
      } finally {
        URL.revokeObjectURL(coreURL);
        URL.revokeObjectURL(wasmURL);
      }

      this.ffmpeg = instance;
      onProgress?.(10, "โหลด FFmpeg สำเร็จ พร้อมเริ่มตัดต่อ");
      return instance;
    })();

    try {
      return await this.loadingPromise;
    } catch (err) {
      this.ffmpeg = null;
      throw err;
    } finally {
      this.loadingPromise = null;
    }
  }

  private resetInstance(): void {
    if (this.ffmpeg) {
      try {
        this.ffmpeg.terminate();
      } catch {
        // Ignore terminate errors
      }
      this.ffmpeg = null;
    }
  }

  private async resolveShotBytes(
    shot: EditorShot,
    mediaBlobs?: Map<string, Blob>
  ): Promise<{ bytes: Uint8Array; ext: string }> {
    const { fetchFile } = await import("@ffmpeg/util");

    if (shot.mediaType === "image") {
      if (shot.imageBlob) {
        const bytes = await fetchFile(shot.imageBlob);
        return { bytes, ext: getExtensionFromMime(shot.imageBlob.type, "png") };
      }
      if (shot.thumbnailDataUrl) {
        const bytes = await fetchFile(shot.thumbnailDataUrl);
        return { bytes, ext: "png" };
      }
      throw new Error(`ไม่พบไฟล์ภาพสำหรับช็อต "${shot.title}"`);
    }

    if (shot.videoBlob) {
      const bytes = await fetchFile(shot.videoBlob);
      return { bytes, ext: getExtensionFromMime(shot.videoBlob.type, "mp4") };
    }

    if (shot.mediaAssetId && mediaBlobs?.has(shot.mediaAssetId)) {
      const blob = mediaBlobs.get(shot.mediaAssetId)!;
      const bytes = await fetchFile(blob);
      return { bytes, ext: getExtensionFromMime(blob.type, "mp4") };
    }

    if (shot.videoUrlFallback) {
      const bytes = await fetchFile(shot.videoUrlFallback);
      return { bytes, ext: "mp4" };
    }

    throw new Error(`ไม่พบไฟล์วิดีโอสำหรับช็อต "${shot.title}"`);
  }

  public async renderProject(
    input: RenderProjectInput,
    options: RenderProjectOptions
  ): Promise<Blob> {
    const { project, audioBlobs, audioDurations, mediaBlobs } = input;
    const {
      resolution,
      fps,
      watermarkText = null,
      preferStreamCopy = false,
      fastMode,
      audioMixer: rawAudioMixer = DEFAULT_AUDIO_MIXER_STATE,
      onProgress,
      signal,
    } = options;
    const useFastEncode =
      fastMode ?? (resolution === "540p" || resolution === "720p");
    const videoEncodeArgs = buildFastVideoEncodeArgs({
      fps,
      fastMode: useFastEncode,
    });
    // Preview Master Mute is for monitoring ONLY — never silently mute exported MP4s!
    const audioMixer: EditorAudioMixerState = {
      ...rawAudioMixer,
      isMasterMuted: false,
    };

    const { items: timelineItems, totalDurationSec } = computeTimelineLayout(
      project.shots
    );

    if (timelineItems.length === 0) {
      throw new Error("ยังไม่มีช็อตวิดีโอในโปรเจกต์ กรุณาเพิ่มคลิปอย่างน้อย 1 ช็อตก่อนส่งออก");
    }

    const tempFiles: string[] = [];
    let ffmpeg: FFmpeg | null = null;
    const onAbort = () => {
      this.resetInstance();
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    try {
      ffmpeg = await this.ensureLoaded(onProgress, signal);
      const { fetchFile } = await import("@ffmpeg/util");
      const { width, height } = RESOLUTION_DIMENSIONS[project.aspectRatio][resolution];

      // Step 0: True Zero-Reencode Stream Copy Fast-Path (-c:v copy) when eligible
      const eligibleForStreamCopy = canUseStreamCopy(project, {
        watermarkText,
        preferStreamCopy,
      });

      if (eligibleForStreamCopy) {
        assertNotAborted(signal);
        onProgress?.(
          15,
          "กำลังส่งออกด้วยโหมดด่วนพิเศษ (ไม่ต้องเรนเดอร์ภาพใหม่)..."
        );

        try {
          const fastInputs: string[] = [];
          for (let i = 0; i < timelineItems.length; i += 1) {
            assertNotAborted(signal);
            const { shot } = timelineItems[i];
            const { bytes, ext } = await this.resolveShotBytes(shot, mediaBlobs);
            const fastIn = `fast_in_${i}.${ext}`;
            tempFiles.push(fastIn);
            await ffmpeg.writeFile(fastIn, bytes, { signal });
            fastInputs.push(fastIn);
          }

          let fastBaseFile = fastInputs[0];
          if (fastInputs.length > 1) {
            const fastList = "fast_concat.txt";
            const fastConcatOut = "fast_concat.mp4";
            tempFiles.push(fastList, fastConcatOut);
            await ffmpeg.writeFile(
              fastList,
              fastInputs.map((f) => `file '${f}'`).join("\n"),
              { signal }
            );
            onProgress?.(55, "กำลังเชื่อมต่อคลิปแบบด่วนพิเศษ (-c:v copy)...");
            const fastCode = await ffmpeg.exec(
              [
                "-f",
                "concat",
                "-safe",
                "0",
                "-i",
                fastList,
                "-c:v",
                "copy",
                "-c:a",
                "aac",
                "-b:a",
                "128k",
                "-ar",
                "44100",
                "-ac",
                "2",
                "-movflags",
                "+faststart",
                fastConcatOut,
              ],
              -1,
              { signal }
            );
            if (fastCode !== 0) {
              throw new Error("STREAM_COPY_FALLBACK");
            }
            fastBaseFile = fastConcatOut;
          }

          const fastOverlays: AudioOverlayMixSpec[] = [];
          const fastVoiceIntervals: VoiceDuckingInterval[] = [];
          const voiceSilencedFast = isTrackSilencedByMixer("a1Voice", audioMixer);
          for (let i = 0; i < timelineItems.length; i += 1) {
            if (voiceSilencedFast) break;
            const item = timelineItems[i];
            if (!item.shot.voiceAssetId || item.shot.voiceVolume <= 0) continue;
            const blob = audioBlobs.get(item.shot.voiceAssetId);
            if (!blob) continue;
            const ext = getExtensionFromMime(blob.type, "mp3");
            const fn = `fast_voice_${i}.${ext}`;
            tempFiles.push(fn);
            await ffmpeg.writeFile(fn, await fetchFile(blob), { signal });
            const vStart = item.timelineStartSec + Math.max(0, item.shot.voiceOffsetSec);
            const vDur = audioDurations?.get(item.shot.voiceAssetId) || item.effectiveDurationSec;
            fastVoiceIntervals.push({ startSec: vStart, endSec: vStart + Math.max(0.2, vDur) });
            fastOverlays.push({
              fileName: fn,
              trackKind: "voice",
              delayMs: Math.max(0, Math.round(vStart * 1000)),
              trimStartSec: 0,
              volume: Math.min(2, Math.max(0, item.shot.voiceVolume)),
            });
          }

          for (let i = 0; i < project.bgmTracks.length; i += 1) {
            const tr = project.bgmTracks[i];
            const tk = tr.trackType === "sfx" ? "a3Sfx" : "a2Bgm";
            if (isTrackSilencedByMixer(tk, audioMixer) || tr.muted || tr.volume <= 0) continue;
            const blob = audioBlobs.get(tr.audioAssetId);
            if (!blob) continue;
            const ext = getExtensionFromMime(blob.type, "mp3");
            const fn = `fast_track_${i}.${ext}`;
            tempFiles.push(fn);
            await ffmpeg.writeFile(fn, await fetchFile(blob), { signal });
            const isLoop = Boolean(tr.loop);
            const startSec = Math.max(0, tr.startTimeSec);
            fastOverlays.push({
              fileName: fn,
              trackKind: tr.trackType,
              delayMs: Math.max(0, Math.round(startSec * 1000)),
              trimStartSec: isLoop ? 0 : Math.max(0, tr.trimStartSec),
              trimEndSec: !isLoop && tr.trimEndSec > tr.trimStartSec ? tr.trimEndSec : undefined,
              volume: Math.min(2, Math.max(0, tr.volume)),
              loop: isLoop,
              loopTargetDurationSec: isLoop
                ? Math.max(0.2, Math.max(tr.trimEndSec - tr.trimStartSec, totalDurationSec - startSec))
                : undefined,
            });
          }

          let fastFinalFile = fastBaseFile;
          if (fastOverlays.length > 0) {
            onProgress?.(78, `กำลังผสมเสียงแบบด่วนพิเศษ (${fastOverlays.length} แทร็ก)...`);
            fastFinalFile = "fast_final.mp4";
            tempFiles.push(fastFinalFile);
            const fastMixArgs = buildFinalAudioMixArgs({
              baseVideoFile: fastBaseFile,
              outputFile: fastFinalFile,
              totalDurationSec,
              watermarkFile: null,
              overlays: fastOverlays,
              autoDucking: Boolean(project.autoDucking),
              duckingLevel: project.duckingLevel ?? 0.25,
              voiceDuckIntervals: fastVoiceIntervals,
            });
            const fastMixCode = await ffmpeg.exec(fastMixArgs, -1, { signal });
            if (fastMixCode !== 0) {
              throw new Error("STREAM_COPY_FALLBACK");
            }
          }

          onProgress?.(95, "กำลังจัดเตรียมไฟล์ MP4...");
          const fastRaw = await ffmpeg.readFile(fastFinalFile, undefined, { signal });
          const fastBytes =
            fastRaw instanceof Uint8Array
              ? new Uint8Array(fastRaw)
              : new TextEncoder().encode(fastRaw);
          onProgress?.(100, "ส่งออกด้วยโหมดด่วนพิเศษเสร็จสมบูรณ์!");
          return new Blob([fastBytes.buffer], { type: "video/mp4" });
        } catch (fastErr) {
          if (signal?.aborted) throw fastErr;
          onProgress?.(
            12,
            `พบคลิปต่างรูปแบบ กำลังสลับเป็นโหมดเรนเดอร์ ${resolution} · ${fps}fps...`
          );
        }
      }

      // Step 1: Trim + speed + frameFit + color filters + fade-black + Thai PNG overlay per shot
      const segmentFiles: string[] = [];
      for (let i = 0; i < timelineItems.length; i++) {
        assertNotAborted(signal);
        const item = timelineItems[i];
        const { shot, effectiveDurationSec } = item;
        const shotLabel = `ช็อตที่ ${i + 1}/${timelineItems.length} (${shot.title})`;

        const basePercent = 10 + Math.round((i / timelineItems.length) * 52);
        onProgress?.(
          basePercent,
          `กำลังเรนเดอร์ ${resolution} · ${fps}fps — ${shotLabel}...`
        );

        const { bytes, ext } = await this.resolveShotBytes(shot, mediaBlobs);
        const inFile = `in_shot_${i}.${ext}`;
        const segFile = `seg_shot_${i}.mp4`;
        tempFiles.push(inFile, segFile);

        await ffmpeg.writeFile(inFile, bytes, { signal });

        // Optional Thai text overlay rendered to transparent PNG via HTML5 Canvas
        let overlayPngFile: string | null = null;
        if (shot.textOverlay?.text?.trim()) {
          const pngBytes = await renderTextOverlayToPngBytes(
            shot.textOverlay,
            width,
            height
          );
          if (pngBytes) {
            overlayPngFile = `overlay_shot_${i}.png`;
            tempFiles.push(overlayPngFile);
            await ffmpeg.writeFile(overlayPngFile, pngBytes, { signal });
          }
        }

        const speed = getShotSpeed(shot);
        const sourceDur = getShotSourceDuration(shot);
        const trimStart = Math.max(0, shot.trimStartSec).toFixed(3);
        const sourceTrimDur = Math.max(0.1, sourceDur).toFixed(3);
        const outDur = Math.max(0.1, effectiveDurationSec);

        // Video filter chain (supports Frame Fit: contain / cover / blur-bg)
        const frameFit = shot.frameFit ?? "contain";
        const preSpeedFilters: string[] = [];
        if (Math.abs(speed - 1) > 0.001) {
          preSpeedFilters.push(`setpts=PTS/${speed.toFixed(4)}`);
        }

        const postFilters: string[] = [...buildFfmpegColorFilters(shot)];

        // Fade-in from black if previous shot faded out to black
        if (i > 0) {
          const prevShot = timelineItems[i - 1].shot;
          const prevTrans = getShotTransitionOut(prevShot);
          if (prevTrans === "fade-black" || prevTrans === "flash-white") {
            const fadeInDur = Math.min(
              getShotTransitionDuration(prevShot),
              outDur * 0.45
            );
            if (fadeInDur >= 0.1) {
              const colorArg = prevTrans === "flash-white" ? ":c=white" : "";
              postFilters.push(
                `fade=t=in:st=0:d=${fadeInDur.toFixed(3)}${colorArg}`
              );
            }
          }
        }

        // Fade-out to black or white if this shot uses fade-black / flash-white
        const curTrans = getShotTransitionOut(shot);
        if (curTrans === "fade-black" || curTrans === "flash-white") {
          const fadeOutDur = Math.min(
            getShotTransitionDuration(shot),
            outDur * 0.45
          );
          if (fadeOutDur >= 0.1) {
            const fadeStart = Math.max(0, outDur - fadeOutDur);
            const colorArg = curTrans === "flash-white" ? ":c=white" : "";
            postFilters.push(
              `fade=t=out:st=${fadeStart.toFixed(3)}:d=${fadeOutDur.toFixed(3)}${colorArg}`
            );
          }
        }

        const buildVideoFilterGraph = (pngInputIdx: number | null): {
          isComplex: boolean;
          vfString: string;
          videoMap: string;
        } => {
          const postStr = postFilters.length > 0 ? `,${postFilters.join(",")}` : "";

          if (frameFit === "blur-bg") {
            const preStr =
              preSpeedFilters.length > 0 ? `${preSpeedFilters.join(",")},` : "";
            const baseGraph =
              `[0:v]${preStr}split[bg][fg];` +
              `[bg]scale=${width}:${height}:force_original_aspect_ratio=increase:flags=fast_bilinear,crop=${width}:${height},boxblur=20:5,eq=brightness=-0.08[bgb];` +
              `[fg]scale=${width}:${height}:force_original_aspect_ratio=decrease:flags=fast_bilinear[fgs];` +
              `[bgb][fgs]overlay=(W-w)/2:(H-h)/2,setsar=1,fps=${fps}${postStr}[vbase]`;
            if (pngInputIdx !== null) {
              return {
                isComplex: true,
                vfString: `${baseGraph};[vbase][${pngInputIdx}:v]overlay=0:0:format=auto[vout]`,
                videoMap: "[vout]",
              };
            }
            return {
              isComplex: true,
              vfString: baseGraph,
              videoMap: "[vbase]",
            };
          }

          const scaleFilter = `${buildFastScaleFilter({ width, height, frameFit })},fps=${fps}`;

          const linear = [...preSpeedFilters, scaleFilter, ...postFilters].join(",");
          if (pngInputIdx !== null) {
            return {
              isComplex: true,
              vfString: `[0:v]${linear}[vbase];[vbase][${pngInputIdx}:v]overlay=0:0:format=auto[vout]`,
              videoMap: "[vout]",
            };
          }
          return {
            isComplex: false,
            vfString: linear,
            videoMap: "0:v:0",
          };
        };

        const isImageShot = shot.mediaType === "image";

        // Audio filter chain (respects track mute/solo + master mute + shot mute)
        const v1Silenced = isTrackSilencedByMixer("v1Audio", audioMixer);
        const wantOriginalAudio =
          !isImageShot && !v1Silenced && !shot.muted && shot.volume > 0;
        const afChain: string[] = [];
        if (wantOriginalAudio) {
          const vol = Math.min(2, Math.max(0, shot.volume)).toFixed(2);
          afChain.push(`volume=${vol}`);
          if (Math.abs(speed - 1) > 0.001) {
            afChain.push(`atempo=${speed.toFixed(4)}`);
          }
          const fadeInAudio = Math.min(getShotAudioFadeIn(shot), outDur * 0.48);
          if (fadeInAudio > 0.05) {
            afChain.push(`afade=t=in:st=0:d=${fadeInAudio.toFixed(3)}`);
          }
          const fadeOutAudio = Math.min(getShotAudioFadeOut(shot), outDur * 0.48);
          if (fadeOutAudio > 0.05) {
            const audioFadeStart = Math.max(0, outDur - fadeOutAudio);
            afChain.push(
              `afade=t=out:st=${audioFadeStart.toFixed(3)}:d=${fadeOutAudio.toFixed(3)}`
            );
          }
          afChain.push("aresample=async=1");
        }

        let exitCode = 1;
        if (wantOriginalAudio) {
          const args: string[] = [
            "-ss",
            trimStart,
            "-t",
            sourceTrimDur,
            "-i",
            inFile,
          ];

          const vGraph = buildVideoFilterGraph(overlayPngFile ? 1 : null);
          if (overlayPngFile) {
            args.push("-i", overlayPngFile);
          }

          if (vGraph.isComplex) {
            args.push(
              "-filter_complex",
              `${vGraph.vfString};[0:a]${afChain.join(",")}[aout]`,
              "-map",
              vGraph.videoMap,
              "-map",
              "[aout]"
            );
          } else {
            args.push(
              "-vf",
              vGraph.vfString,
              "-af",
              afChain.join(","),
              "-map",
              "0:v:0",
              "-map",
              "0:a:0"
            );
          }

          args.push(
            ...videoEncodeArgs,
            "-c:a",
            "aac",
            "-ar",
            "44100",
            "-ac",
            "2",
            "-b:a",
            "192k",
            "-t",
            outDur.toFixed(3),
            segFile
          );

          exitCode = await ffmpeg.exec(args, -1, { signal });
        }

        // Fallback when shot is muted, is an image shot, OR source video has no audio stream -> synthesize silent stereo track via anullsrc
        if (exitCode !== 0) {
          assertNotAborted(signal);
          const silentArgs = buildSilentClipInputArgs({
            inFile,
            isImageShot,
            trimStartSec: Math.max(0, shot.trimStartSec),
            sourceTrimDurSec: Math.max(0.1, sourceDur),
            outDurSec: outDur,
          });

          const silentVGraph = buildVideoFilterGraph(overlayPngFile ? 2 : null);
          if (overlayPngFile) {
            silentArgs.push("-i", overlayPngFile);
          }

          if (silentVGraph.isComplex) {
            silentArgs.push(
              "-filter_complex",
              silentVGraph.vfString,
              "-map",
              silentVGraph.videoMap,
              "-map",
              "1:a:0"
            );
          } else {
            silentArgs.push(
              "-vf",
              silentVGraph.vfString,
              "-map",
              "0:v:0",
              "-map",
              "1:a:0"
            );
          }

          silentArgs.push(
            ...videoEncodeArgs,
            "-c:a",
            "aac",
            "-ar",
            "44100",
            "-ac",
            "2",
            "-b:a",
            "192k",
            "-t",
            outDur.toFixed(3),
            segFile
          );

          const silentCode = await ffmpeg.exec(silentArgs, -1, { signal });
          if (silentCode !== 0) {
            throw new Error(`ไม่สามารถประมวลผล${shotLabel}ได้`);
          }
        }

        segmentFiles.push(segFile);
        // Free raw input and overlay PNG immediately to reduce WASM RAM footprint
        try {
          await ffmpeg.deleteFile(inFile);
        } catch {
          // ignore
        }
        if (overlayPngFile) {
          try {
            await ffmpeg.deleteFile(overlayPngFile);
          } catch {
            // ignore
          }
        }
      }

      // Step 2: Memory-Safe Concat & Pairwise Transition Merging (max 2 inputs at a time!)
      assertNotAborted(signal);
      onProgress?.(66, "กำลังเชื่อมต่อช็อตวิดีโอและทรานซิชัน...");

      let concatVideoFile = segmentFiles[0];
      const adjustedStarts: number[] = timelineItems.map((it) => it.timelineStartSec);
      let adjustedTotalDurationSec = totalDurationSec;

      if (segmentFiles.length > 1) {
        const { hasAnyXfade: hasXfadeTransition } = inspectXfadeSeams(
          timelineItems.map((it) => it.shot)
        );

        let xfadeSucceeded = false;
        if (hasXfadeTransition) {
          // Pairwise / sequential 2-input merge prevents mobile Chrome WASM OOM on 10+ clips
          const plan = buildPairwiseMergePlan({
            segmentFiles,
            durationsSec: timelineItems.map((it) => it.effectiveDurationSec),
            seams: timelineItems.slice(0, -1).map((it) => ({
              xfadeName: mapTransitionToFfmpegXfade(getShotTransitionOut(it.shot)),
              durationSec: getShotTransitionDuration(it.shot),
            })),
          });

          let pairwiseOk = true;
          for (const step of plan.steps) {
            assertNotAborted(signal);
            const pct =
              66 + Math.round(((step.stepIndex + 1) / step.totalSteps) * 13);
            onProgress?.(
              pct,
              `กำลังเชื่อมต่อช็อต ${step.stepIndex + 1}/${step.totalSteps}...`
            );
            tempFiles.push(step.outputFile);

            let stepCode = 1;
            if (step.xfadeName && step.overlapSec >= 0.08) {
              const pairArgs = [
                "-i",
                step.leftInput,
                "-i",
                step.rightInput,
                "-filter_complex",
                `[0:v][1:v]xfade=transition=${step.xfadeName}:duration=${step.overlapSec.toFixed(3)}:offset=${step.offsetSec.toFixed(3)}[vxf];[0:a][1:a]acrossfade=d=${step.overlapSec.toFixed(3)}[axf]`,
                "-map",
                "[vxf]",
                "-map",
                "[axf]",
                ...videoEncodeArgs,
                "-c:a",
                "aac",
                "-ar",
                "44100",
                "-ac",
                "2",
                "-b:a",
                "192k",
                step.outputFile,
              ];
              stepCode = await ffmpeg.exec(pairArgs, -1, { signal });
            } else {
              // Hard cut seam -> zero-reencode -c copy concat for this pair (instant + 0 RAM!)
              const pairList = `pair_list_${step.stepIndex}.txt`;
              tempFiles.push(pairList);
              await ffmpeg.writeFile(
                pairList,
                `file '${step.leftInput}'\nfile '${step.rightInput}'`,
                { signal }
              );
              stepCode = await ffmpeg.exec(
                buildSegmentConcatArgs(pairList, step.outputFile),
                -1,
                { signal }
              );
              try {
                await ffmpeg.deleteFile(pairList);
              } catch {
                // ignore
              }
            }

            if (stepCode !== 0) {
              pairwiseOk = false;
              break;
            }

            // Immediately free consumed intermediate files from MEMFS before the next pair
            for (const consumed of step.deleteAfterStep) {
              try {
                await ffmpeg.deleteFile(consumed);
              } catch {
                // ignore
              }
            }
          }

          if (pairwiseOk && plan.finalOutputFile) {
            concatVideoFile = plan.finalOutputFile;
            xfadeSucceeded = true;
            for (let i = 0; i < plan.adjustedStarts.length; i += 1) {
              adjustedStarts[i] = plan.adjustedStarts[i];
            }
            adjustedTotalDurationSec = plan.adjustedTotalDurationSec;
          }
        }

        if (!xfadeSucceeded) {
          const concatListFile = "concat_list.txt";
          concatVideoFile = "concat_base.mp4";
          tempFiles.push(concatListFile, concatVideoFile);

          const listContent = segmentFiles.map((f) => `file '${f}'`).join("\n");
          await ffmpeg.writeFile(concatListFile, listContent, { signal });

          const concatCode = await ffmpeg.exec(
            buildSegmentConcatArgs(concatListFile, concatVideoFile),
            -1,
            { signal }
          );

          if (concatCode !== 0) {
            throw new Error("ไม่สามารถต่อคลิปวิดีโอเข้าด้วยกันได้");
          }

          // Free all per-shot segments immediately after -c copy concat
          for (const seg of segmentFiles) {
            try {
              await ffmpeg.deleteFile(seg);
            } catch {
              // ignore
            }
          }
          try {
            await ffmpeg.deleteFile(concatListFile);
          } catch {
            // ignore
          }
        }
      }

      // Step 3: Collect voiceovers + BGM/SFX tracks to mix
      const overlays: AudioOverlayMixSpec[] = [];
      const voiceDuckIntervals: VoiceDuckingInterval[] =
        buildActiveVoiceDuckingIntervals({
          items: timelineItems.map((item, i) => ({
            shot: item.shot,
            timelineStartSec: adjustedStarts[i] ?? item.timelineStartSec,
            effectiveDurationSec: item.effectiveDurationSec,
          })),
          audioMixer,
          audioDurations,
        });

      const voiceSilenced = isTrackSilencedByMixer("a1Voice", audioMixer);
      for (let i = 0; i < timelineItems.length; i++) {
        if (voiceSilenced) break;
        const item = timelineItems[i];
        const { shot } = item;
        const shotStartSec = adjustedStarts[i] ?? item.timelineStartSec;
        if (!shot.voiceAssetId || shot.voiceVolume <= 0) continue;
        const blob = audioBlobs.get(shot.voiceAssetId);
        if (!blob) continue;

        const ext = getExtensionFromMime(blob.type, "mp3");
        const fileName = `voice_shot_${i}.${ext}`;
        tempFiles.push(fileName);
        await ffmpeg.writeFile(fileName, await fetchFile(blob), { signal });

        const voiceStartSec = shotStartSec + Math.max(0, shot.voiceOffsetSec);

        overlays.push({
          fileName,
          trackKind: "voice",
          delayMs: Math.max(0, Math.round(voiceStartSec * 1000)),
          trimStartSec: 0,
          volume: Math.min(2, Math.max(0, shot.voiceVolume)),
        });
      }

      for (let i = 0; i < project.bgmTracks.length; i++) {
        const track = project.bgmTracks[i];
        const trackKey = track.trackType === "sfx" ? "a3Sfx" : "a2Bgm";
        if (isTrackSilencedByMixer(trackKey, audioMixer)) continue;
        if (track.muted || track.volume <= 0) continue;
        const blob = audioBlobs.get(track.audioAssetId);
        if (!blob) continue;

        const ext = getExtensionFromMime(blob.type, "mp3");
        const fileName = `track_audio_${i}.${ext}`;
        tempFiles.push(fileName);
        await ffmpeg.writeFile(fileName, await fetchFile(blob), { signal });

        const isLoop = Boolean(track.loop);
        const startSec = Math.max(0, track.startTimeSec);
        const loopTargetDur = isLoop
          ? Math.max(
              0.2,
              Math.max(
                track.trimEndSec - track.trimStartSec,
                adjustedTotalDurationSec - startSec
              )
            )
          : undefined;

        overlays.push({
          fileName,
          trackKind: track.trackType,
          delayMs: Math.max(0, Math.round(startSec * 1000)),
          trimStartSec: isLoop ? 0 : Math.max(0, track.trimStartSec),
          trimEndSec:
            !isLoop && track.trimEndSec > track.trimStartSec
              ? track.trimEndSec
              : undefined,
          volume: Math.min(2, Math.max(0, track.volume)),
          loop: isLoop,
          loopTargetDurationSec: loopTargetDur,
          fadeOutSec:
            !isLoop && track.fadeOutSec && track.fadeOutSec > 0
              ? track.fadeOutSec
              : undefined,
        });
      }

      const hasWatermark = Boolean(watermarkText && watermarkText.trim().length > 0);
      // Always run the final mux pass so AAC 44.1kHz stereo + faststart is guaranteed on every exported MP4
      assertNotAborted(signal);
      onProgress?.(
        80,
        overlays.length > 0
          ? `กำลังผสมเสียงพากย์และเพลงประกอบ (${overlays.length} แทร็ก)...`
          : "กำลังประกอบไฟล์ MP4 และปรับเสียงมาตรฐาน..."
      );

      const finalFile = "out_final.mp4";
      tempFiles.push(finalFile);

      // Render watermark to transparent PNG via HTML5 Canvas (no drawtext font issues)
      let watermarkFile: string | null = null;
      if (hasWatermark && watermarkText) {
        const wmBytes = await createWatermarkPng(watermarkText, width, height);
        if (wmBytes) {
          watermarkFile = "watermark.png";
          tempFiles.push(watermarkFile);
          await ffmpeg.writeFile(watermarkFile, wmBytes, { signal });
        }
      }

      const finalArgs = buildFinalAudioMixArgs({
        baseVideoFile: concatVideoFile,
        outputFile: finalFile,
        totalDurationSec: adjustedTotalDurationSec,
        watermarkFile,
        overlays,
        autoDucking: Boolean(project.autoDucking),
        duckingLevel: project.duckingLevel ?? 0.25,
        voiceDuckIntervals,
      });

      const mixCode = await ffmpeg.exec(finalArgs, -1, { signal });
      if (mixCode !== 0) {
        throw new Error("ไม่สามารถผสมเสียงและประกอบไฟล์ MP4 ขั้นสุดท้ายได้");
      }

      assertNotAborted(signal);
      onProgress?.(94, "กำลังจัดเตรียมไฟล์ MP4 สำหรับดาวน์โหลด...");

      const rawData = await ffmpeg.readFile(finalFile, undefined, { signal });
      const bytes =
        rawData instanceof Uint8Array
          ? new Uint8Array(rawData)
          : new TextEncoder().encode(rawData);

      onProgress?.(100, "เรนเดอร์เสร็จสมบูรณ์ พร้อมดาวน์โหลด!");
      return new Blob([bytes.buffer], { type: "video/mp4" });
    } catch (error) {
      if (isWasmOomError(error)) {
        this.resetInstance();
        throw new Error(
          `หน่วยความจำมือถือไม่พอสำหรับ ${timelineItems.length} ช็อตพร้อมทรานซิชัน ลองปิดทรานซิชันหรือลดเป็น 540p`
        );
      }
      throw toThaiRenderError(error);
    } finally {
      signal?.removeEventListener("abort", onAbort);
      if (ffmpeg && ffmpeg.loaded) {
        for (const file of new Set(tempFiles)) {
          try {
            await ffmpeg.deleteFile(file);
          } catch {
            // File may already be deleted or never created
          }
        }
      }
    }
  }
}

export const renderEngine = new LocalVideoRenderEngine();
