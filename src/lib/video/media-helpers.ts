"use client";

import type { EditorShot } from "@/types/studio";

export function formatTimecode(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatDurationShort(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  if (safe < 60) {
    return `${safe.toFixed(1)} วิ`;
  }
  const mins = Math.floor(safe / 60);
  const rem = (safe % 60).toFixed(1).padStart(4, "0");
  return `${mins}:${rem} นาที`;
}

export function getShotSpeed(shot: EditorShot): number {
  const raw = shot.speed;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 1;
  return Math.min(2, Math.max(0.5, raw));
}

export function getShotSourceDuration(shot: EditorShot): number {
  const start = Math.max(0, shot.trimStartSec);
  const end = Math.max(start, shot.trimEndSec);
  const dur = end - start;
  return dur > 0.05 ? dur : Math.max(0.1, shot.durationSec || 0.1);
}

export function getShotEffectiveDuration(shot: EditorShot): number {
  const sourceDur = getShotSourceDuration(shot);
  const speed = getShotSpeed(shot);
  return Math.max(0.1, Math.round((sourceDur / speed) * 100) / 100);
}

export interface ComputedShotTiming {
  shot: EditorShot;
  index: number;
  timelineStartSec: number;
  timelineEndSec: number;
  effectiveDurationSec: number;
}

export function computeTimelineLayout(shots: EditorShot[]): {
  items: ComputedShotTiming[];
  totalDurationSec: number;
} {
  const sorted = [...shots].sort((a, b) => a.order - b.order);
  let cursor = 0;
  const items: ComputedShotTiming[] = sorted.map((shot, index) => {
    const effectiveDurationSec = getShotEffectiveDuration(shot);
    const timelineStartSec = cursor;
    const timelineEndSec = cursor + effectiveDurationSec;
    cursor = timelineEndSec;
    return {
      shot,
      index,
      timelineStartSec,
      timelineEndSec,
      effectiveDurationSec,
    };
  });
  return { items, totalDurationSec: cursor };
}

export function reindexShots(shots: EditorShot[]): EditorShot[] {
  return shots.map((shot, index) => ({
    ...shot,
    order: index,
  }));
}

/**
 * Extracts video duration and a first-frame thumbnail Data URL from a Blob or URL.
 * Always revokes any temporary Object URL created internally.
 */
export async function probeVideoMetadata(
  source: Blob | string
): Promise<{ durationSec: number; thumbnailDataUrl?: string }> {
  const isBlob = typeof source !== "string";
  const objectUrl = isBlob ? URL.createObjectURL(source) : source;

  try {
    return await new Promise((resolve, reject) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.muted = true;
      video.playsInline = true;
      if (!isBlob) {
        video.crossOrigin = "anonymous";
      }

      let settled = false;
      const finish = (result: { durationSec: number; thumbnailDataUrl?: string }) => {
        if (settled) return;
        settled = true;
        video.onerror = null;
        video.onloadedmetadata = null;
        video.onseeked = null;
        video.removeAttribute("src");
        video.load();
        resolve(result);
      };

      const timeoutId = window.setTimeout(() => {
        finish({ durationSec: 5 });
      }, 8000);

      video.onerror = () => {
        window.clearTimeout(timeoutId);
        if (!settled) {
          settled = true;
          video.onerror = null;
          video.onloadedmetadata = null;
          video.onseeked = null;
          reject(new Error("ไม่สามารถอ่านข้อมูลไฟล์วิดีโอนี้ได้"));
        }
      };

      video.onloadedmetadata = () => {
        const durationSec =
          Number.isFinite(video.duration) && video.duration > 0
            ? Math.round(video.duration * 10) / 10
            : 5;

        const targetTime = Math.min(0.15, Math.max(0, durationSec / 4));
        const captureFrame = () => {
          window.clearTimeout(timeoutId);
          try {
            const width = 320;
            const aspect =
              video.videoWidth && video.videoHeight
                ? video.videoWidth / video.videoHeight
                : 16 / 9;
            const height = Math.max(90, Math.round(width / aspect));
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (ctx) {
              ctx.drawImage(video, 0, 0, width, height);
              const thumbnailDataUrl = canvas.toDataURL("image/jpeg", 0.72);
              finish({ durationSec, thumbnailDataUrl });
              return;
            }
          } catch {
            // Cross-origin canvas taint fallback — still return duration
          }
          finish({ durationSec });
        };

        video.onseeked = captureFrame;
        try {
          video.currentTime = targetTime;
        } catch {
          captureFrame();
        }
      };

      video.src = objectUrl;
    });
  } finally {
    if (isBlob) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

/**
 * Extracts audio duration from a Blob using HTMLAudioElement.
 * Always revokes the temporary Object URL after reading metadata.
 */
export async function probeAudioDuration(blob: Blob): Promise<number> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    return await new Promise<number>((resolve) => {
      const audio = document.createElement("audio");
      audio.preload = "metadata";

      let settled = false;
      const done = (dur: number) => {
        if (settled) return;
        settled = true;
        audio.onerror = null;
        audio.onloadedmetadata = null;
        audio.removeAttribute("src");
        audio.load();
        resolve(dur);
      };

      const timeoutId = window.setTimeout(() => done(0), 6000);

      audio.onloadedmetadata = () => {
        window.clearTimeout(timeoutId);
        const dur =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? Math.round(audio.duration * 10) / 10
            : 0;
        done(dur);
      };

      audio.onerror = () => {
        window.clearTimeout(timeoutId);
        done(0);
      };

      audio.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
