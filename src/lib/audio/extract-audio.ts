"use client";

import type { FFmpeg } from "@ffmpeg/ffmpeg";
import { probeAudioDuration } from "@/lib/video/media-helpers";

const ALLOWED_VIDEO_EXTENSIONS = new Set(["mp4", "mov", "webm", "mkv", "m4v"]);

/**
 * Sanitizes arbitrary mobile/desktop filenames (including Thai, spaces, emojis)
 * into a safe ASCII filename for FFmpeg.wasm virtual FS.
 */
export function sanitizeVirtualFilename(
  originalName: string,
  fallbackExt = "mp4"
): string {
  const trimmed = (originalName || "").trim();
  const lastDot = trimmed.lastIndexOf(".");
  const rawBase = lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed;
  const rawExt = lastDot > 0 ? trimmed.slice(lastDot + 1).toLowerCase() : "";

  const safeBase = rawBase
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);

  const cleanExt = rawExt.replace(/[^a-z0-9]/g, "");
  const finalExt = ALLOWED_VIDEO_EXTENSIONS.has(cleanExt)
    ? cleanExt
    : fallbackExt;

  return `${safeBase || "input_video"}.${finalExt}`;
}

export interface ExtractedAudioResult {
  blob: Blob;
  durationSec: number;
  mimeType: string;
}

let cachedExtractorFfmpeg: FFmpeg | null = null;
let loadingExtractorPromise: Promise<FFmpeg> | null = null;

async function ensureExtractorFfmpegLoaded(
  onProgress?: (pct: number) => void
): Promise<FFmpeg> {
  if (cachedExtractorFfmpeg && cachedExtractorFfmpeg.loaded) {
    return cachedExtractorFfmpeg;
  }
  if (loadingExtractorPromise) {
    return loadingExtractorPromise;
  }

  loadingExtractorPromise = (async () => {
    onProgress?.(8);
    const [{ FFmpeg: FFmpegClass }, { toBlobURL }] = await Promise.all([
      import("@ffmpeg/ffmpeg"),
      import("@ffmpeg/util"),
    ]);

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
      await instance.load({ coreURL, wasmURL });
    } finally {
      URL.revokeObjectURL(coreURL);
      URL.revokeObjectURL(wasmURL);
    }

    cachedExtractorFfmpeg = instance;
    onProgress?.(20);
    return instance;
  })();

  try {
    return await loadingExtractorPromise;
  } catch (err) {
    cachedExtractorFfmpeg = null;
    throw err;
  } finally {
    loadingExtractorPromise = null;
  }
}

function isNoAudioStreamLog(logs: string[]): boolean {
  const combined = logs.join("\n").toLowerCase();
  return (
    combined.includes("does not contain any stream") ||
    combined.includes("matches no streams") ||
    combined.includes("stream map") && combined.includes("not found")
  );
}

/**
 * Extracts an audio track from a video file strictly client-side using the
 * self-hosted single-thread FFmpeg.wasm core (0 Baht, no server upload).
 */
export async function extractAudioFromVideo(
  videoFile: File,
  onProgress?: (pct: number) => void
): Promise<ExtractedAudioResult> {
  if (!videoFile || videoFile.size <= 0) {
    throw new Error("ไฟล์ว่างเปล่า กรุณาเลือกไฟล์วิดีโอหรือเสียงที่ถูกต้อง");
  }

  // If the user selected a plain audio file, return it directly without re-encoding
  if (videoFile.type.startsWith("audio/")) {
    onProgress?.(60);
    const durationSec = await probeAudioDuration(videoFile);
    onProgress?.(100);
    return {
      blob: videoFile,
      durationSec: Math.max(0.5, durationSec),
      mimeType: videoFile.type || "audio/mpeg",
    };
  }

  const ffmpeg = await ensureExtractorFfmpegLoaded(onProgress);
  const { fetchFile } = await import("@ffmpeg/util");

  const uniquePrefix = `ext_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const inputName = `${uniquePrefix}_${sanitizeVirtualFilename(videoFile.name)}`;
  const outputM4a = `${uniquePrefix}_out.m4a`;
  const outputWav = `${uniquePrefix}_out.wav`;

  const logs: string[] = [];
  const logHandler = ({ message }: { message: string }) => {
    if (logs.length < 200) logs.push(message);
  };
  const progressHandler = ({ progress }: { progress: number }) => {
    if (Number.isFinite(progress)) {
      const pct = Math.min(94, Math.max(25, Math.round(25 + progress * 68)));
      onProgress?.(pct);
    }
  };

  ffmpeg.on("log", logHandler);
  ffmpeg.on("progress", progressHandler);

  try {
    onProgress?.(25);
    const bytes = await fetchFile(videoFile);
    await ffmpeg.writeFile(inputName, bytes);

    let resultBlob: Blob | null = null;
    let resultMime = "audio/mp4";

    // Primary attempt: AAC (.m4a)
    const aacExitCode = await ffmpeg.exec([
      "-i",
      inputName,
      "-vn",
      "-ar",
      "44100",
      "-ac",
      "2",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      outputM4a,
    ]);

    if (aacExitCode === 0) {
      const data = await ffmpeg.readFile(outputM4a);
      if (data instanceof Uint8Array && data.byteLength > 0) {
        const copy = new Uint8Array(data.byteLength);
        copy.set(data);
        resultBlob = new Blob([copy.buffer], { type: "audio/mp4" });
        resultMime = "audio/mp4";
      }
    } else if (isNoAudioStreamLog(logs)) {
      throw new Error("วิดีโอนี้ไม่มีแทร็กเสียงให้ดึงออกมา");
    }

    // Fallback attempt: 16-bit PCM WAV if AAC encoding failed
    if (!resultBlob) {
      logs.length = 0;
      const wavExitCode = await ffmpeg.exec([
        "-i",
        inputName,
        "-vn",
        "-ar",
        "44100",
        "-ac",
        "2",
        "-c:a",
        "pcm_s16le",
        outputWav,
      ]);

      if (wavExitCode === 0) {
        const data = await ffmpeg.readFile(outputWav);
        if (data instanceof Uint8Array && data.byteLength > 0) {
          const copy = new Uint8Array(data.byteLength);
          copy.set(data);
          resultBlob = new Blob([copy.buffer], { type: "audio/wav" });
          resultMime = "audio/wav";
        }
      } else if (isNoAudioStreamLog(logs)) {
        throw new Error("วิดีโอนี้ไม่มีแทร็กเสียงให้ดึงออกมา");
      }
    }

    if (!resultBlob || resultBlob.size === 0) {
      throw new Error("วิดีโอนี้ไม่มีแทร็กเสียงให้ดึงออกมา");
    }

    onProgress?.(96);
    const durationSec = await probeAudioDuration(resultBlob);
    onProgress?.(100);

    return {
      blob: resultBlob,
      durationSec: Math.max(0.5, durationSec),
      mimeType: resultMime,
    };
  } finally {
    ffmpeg.off("log", logHandler);
    ffmpeg.off("progress", progressHandler);
    await ffmpeg.deleteFile(inputName).catch(() => {});
    await ffmpeg.deleteFile(outputM4a).catch(() => {});
    await ffmpeg.deleteFile(outputWav).catch(() => {});
  }
}
