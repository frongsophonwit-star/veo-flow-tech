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
 * Pure, bounds-safe helper to reorder a shot from `fromIndex` to `toIndex`,
 * preserving all shot IDs/metadata and normalizing `order` indices.
 */
export function reorderShots(
  shots: EditorShot[],
  fromIndex: number,
  toIndex: number
): EditorShot[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= shots.length ||
    toIndex >= shots.length
  ) {
    return reindexShots([...shots]);
  }
  const copy = [...shots];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return reindexShots(copy);
}

/**
 * Resolves which clip covers `currentTimeSec` along the computed timeline.
 * Clamps cleanly to first clip when time < 0 and last clip when time >= totalDuration.
 */
export function getClipAtTime(
  shots: EditorShot[],
  currentTimeSec: number
): ComputedShotTiming | null {
  const { items } = computeTimelineLayout(shots);
  if (items.length === 0) return null;
  const safeTime = Number.isFinite(currentTimeSec) ? Math.max(0, currentTimeSec) : 0;
  const exact = items.find(
    (it) => safeTime >= it.timelineStartSec && safeTime < it.timelineEndSec
  );
  if (exact) return exact;
  return items[items.length - 1];
}

/**
 * Single source of truth for shot trim clamping.
 * Guarantees 0 <= trimStartSec < trimEndSec <= sourceDurationSec (min gap 0.2s).
 */
export function clampShotTrim(
  shot: Pick<EditorShot, "durationSec" | "trimStartSec" | "trimEndSec">,
  next?: { trimStartSec?: number; trimEndSec?: number }
): { sourceDurationSec: number; trimStartSec: number; trimEndSec: number } {
  const rawSource = Math.max(
    0.2,
    Number.isFinite(shot.durationSec) ? shot.durationSec : 0,
    Number.isFinite(shot.trimEndSec) ? shot.trimEndSec : 0
  );
  const sourceDurationSec = Math.round(rawSource * 10) / 10;
  const minGap = Math.min(0.2, sourceDurationSec);

  let trimStartSec =
    next?.trimStartSec !== undefined && Number.isFinite(next.trimStartSec)
      ? next.trimStartSec
      : Number.isFinite(shot.trimStartSec)
        ? shot.trimStartSec
        : 0;
  let trimEndSec =
    next?.trimEndSec !== undefined && Number.isFinite(next.trimEndSec)
      ? next.trimEndSec
      : Number.isFinite(shot.trimEndSec)
        ? shot.trimEndSec
        : sourceDurationSec;

  trimStartSec = Math.max(0, Math.min(trimStartSec, sourceDurationSec - minGap));
  trimEndSec = Math.max(
    Math.min(sourceDurationSec, trimStartSec + minGap),
    Math.min(trimEndSec, sourceDurationSec)
  );
  if (trimStartSec >= trimEndSec) {
    trimStartSec = Math.max(0, trimEndSec - minGap);
  }

  return {
    sourceDurationSec,
    trimStartSec: Math.round(trimStartSec * 10) / 10,
    trimEndSec: Math.round(trimEndSec * 10) / 10,
  };
}

/**
 * Splits the clip covering `timelineTimeSec` (or `fallbackShotId`) into two clips
 * whose combined source duration equals the original trimmed clip.
 * Falls back to midpoint if playhead is too close to the clip's start/end edges.
 */
export function splitShotAtTimelineTime(
  shots: EditorShot[],
  timelineTimeSec: number,
  options?: { fallbackShotId?: string; createId?: () => string }
): { nextShots: EditorShot[]; secondShotId: string } | null {
  const { items } = computeTimelineLayout(shots);
  if (items.length === 0) return null;

  const target =
    items.find(
      (it) =>
        timelineTimeSec >= it.timelineStartSec &&
        timelineTimeSec < it.timelineEndSec
    ) ??
    (options?.fallbackShotId
      ? items.find((it) => it.shot.id === options.fallbackShotId)
      : undefined) ??
    items[items.length - 1];

  if (!target) return null;

  const source = target.shot;
  const clamped = clampShotTrim(source);
  const trimmedLen = clamped.trimEndSec - clamped.trimStartSec;
  if (trimmedLen < 0.4) return null;

  const speed = getShotSpeed(source);
  const localTimeline = Math.max(0, timelineTimeSec - target.timelineStartSec);
  const candidate =
    Math.round((clamped.trimStartSec + localTimeline * speed) * 10) / 10;
  const midpoint =
    Math.round(((clamped.trimStartSec + clamped.trimEndSec) / 2) * 10) / 10;

  const splitPoint =
    candidate >= clamped.trimStartSec + 0.2 &&
    candidate <= clamped.trimEndSec - 0.2
      ? candidate
      : midpoint;

  if (
    splitPoint < clamped.trimStartSec + 0.2 ||
    splitPoint > clamped.trimEndSec - 0.2
  ) {
    return null;
  }

  const secondShotId = options?.createId
    ? options.createId()
    : `${source.id}-part2-${Date.now()}`;

  const firstPart: EditorShot = {
    ...source,
    durationSec: clamped.sourceDurationSec,
    title: `${source.title} (ส่วนที่ 1)`,
    trimStartSec: clamped.trimStartSec,
    trimEndSec: splitPoint,
  };
  const secondPart: EditorShot = {
    ...source,
    id: secondShotId,
    durationSec: clamped.sourceDurationSec,
    title: `${source.title} (ส่วนที่ 2)`,
    trimStartSec: splitPoint,
    trimEndSec: clamped.trimEndSec,
  };

  const ordered = items.map((it) => it.shot);
  const nextShots = [...ordered];
  nextShots.splice(target.index, 1, firstPart, secondPart);

  return {
    nextShots: reindexShots(nextShots),
    secondShotId,
  };
}

/**
 * Converts a pointer clientX coordinate on a scrollable timeline ruler
 * into an exact clamped timestamp in seconds.
 */
export function pixelToTime(
  clientX: number,
  rectLeft: number,
  scrollLeft: number,
  pxPerSecond: number,
  totalDuration: number
): number {
  const safePx =
    Number.isFinite(pxPerSecond) && pxPerSecond > 0 ? pxPerSecond : 1;
  const safeDur =
    Number.isFinite(totalDuration) && totalDuration > 0 ? totalDuration : 0;
  const x = Math.max(0, clientX - rectLeft + Math.max(0, scrollLeft));
  const raw = x / safePx;
  return Math.max(0, Math.min(safeDur, Math.round(raw * 100) / 100));
}

export interface ResolvedSeekTarget {
  clampedTimeSec: number;
  clipId: string;
  clipIndex: number;
  timelineStartSec: number;
  localVideoTimeSec: number;
}

/**
 * Maps a global timeline timestamp across trimmed & speed-adjusted clips
 * to the exact target clip and local `<video>` currentTime.
 */
export function resolveSeekTarget(
  shots: EditorShot[],
  targetTimeSec: number
): ResolvedSeekTarget | null {
  const { items, totalDurationSec } = computeTimelineLayout(shots);
  if (items.length === 0) return null;

  const clampedTimeSec = Math.max(
    0,
    Math.min(totalDurationSec, Number.isFinite(targetTimeSec) ? targetTimeSec : 0)
  );
  const hit =
    items.find(
      (it) =>
        clampedTimeSec >= it.timelineStartSec &&
        clampedTimeSec < it.timelineEndSec
    ) ?? items[items.length - 1];

  const speed = getShotSpeed(hit.shot);
  const localTimelineOffset = Math.max(
    0,
    Math.min(hit.effectiveDurationSec, clampedTimeSec - hit.timelineStartSec)
  );
  const clampedTrim = clampShotTrim(hit.shot);
  const localVideoTimeSec = Math.min(
    clampedTrim.trimEndSec,
    Math.max(
      clampedTrim.trimStartSec,
      Math.round((clampedTrim.trimStartSec + localTimelineOffset * speed) * 100) /
        100
    )
  );

  return {
    clampedTimeSec,
    clipId: hit.shot.id,
    clipIndex: hit.index,
    timelineStartSec: hit.timelineStartSec,
    localVideoTimeSec,
  };
}

/**
 * Resolves Previous Clip (`|<`) skip target cleanly without getting stuck.
 */
export function getPrevClipBoundary(
  shots: EditorShot[],
  currentTimeSec: number
): { timeSec: number; clipId: string } | null {
  const { items } = computeTimelineLayout(shots);
  if (items.length === 0) return null;
  const active = getClipAtTime(shots, currentTimeSec) ?? items[0];
  if (currentTimeSec - active.timelineStartSec > 0.6 || active.index === 0) {
    return { timeSec: active.timelineStartSec, clipId: active.shot.id };
  }
  const prev = items[active.index - 1];
  return { timeSec: prev.timelineStartSec, clipId: prev.shot.id };
}

/**
 * Resolves Next Clip (`>|`) skip target cleanly across clip boundaries.
 */
export function getNextClipBoundary(
  shots: EditorShot[],
  currentTimeSec: number
): { timeSec: number; clipId: string; reachedEnd: boolean } | null {
  const { items, totalDurationSec } = computeTimelineLayout(shots);
  if (items.length === 0) return null;
  const active = getClipAtTime(shots, currentTimeSec) ?? items[0];
  if (active.index + 1 < items.length) {
    const next = items[active.index + 1];
    return {
      timeSec: next.timelineStartSec,
      clipId: next.shot.id,
      reachedEnd: false,
    };
  }
  return {
    timeSec: totalDurationSec,
    clipId: active.shot.id,
    reachedEnd: true,
  };
}

/**
 * Releases mobile/desktop hardware video decoders immediately.
 */
function releaseVideoElement(video: HTMLVideoElement): void {
  try {
    video.pause();
  } catch {
    // Ignore pause errors on detached elements
  }
  video.onerror = null;
  video.onloadedmetadata = null;
  video.onseeked = null;
  video.removeAttribute("src");
  try {
    video.load();
  } catch {
    // Ignore reload errors
  }
}

/**
 * Checks whether an error is a browser/IndexedDB storage quota error.
 */
export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = "name" in err ? String((err as { name: unknown }).name) : "";
  const message =
    "message" in err ? String((err as { message: unknown }).message) : "";
  const code = "code" in err ? Number((err as { code: unknown }).code) : 0;
  return (
    name === "QuotaExceededError" ||
    name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    code === 22 ||
    code === 1014 ||
    /quota/i.test(message)
  );
}

/**
 * Extracts video duration and a downscaled JPEG thumbnail (max 240px, quality 0.6)
 * using preload="metadata" with a strict 5-second timeout fallback.
 * Immediately releases hardware video decoders and revokes temporary Object URLs.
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
      const finish = (result: {
        durationSec: number;
        thumbnailDataUrl?: string;
      }) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        releaseVideoElement(video);
        resolve(result);
      };

      // Strict 5-second fallback so mobile Chrome never hangs on loadedmetadata/seeked
      const timeoutId = window.setTimeout(() => {
        const fallbackDur =
          Number.isFinite(video.duration) && video.duration > 0
            ? Math.round(video.duration * 10) / 10
            : 5;
        finish({ durationSec: fallbackDur });
      }, 5000);

      video.onerror = () => {
        window.clearTimeout(timeoutId);
        if (!settled) {
          settled = true;
          releaseVideoElement(video);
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
          try {
            const maxW = 240;
            const aspect =
              video.videoWidth && video.videoHeight
                ? video.videoWidth / video.videoHeight
                : 16 / 9;
            const width = video.videoWidth
              ? Math.min(maxW, video.videoWidth)
              : maxW;
            const height = Math.max(60, Math.round(width / aspect));
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (ctx) {
              ctx.drawImage(video, 0, 0, width, height);
              const thumbnailDataUrl = canvas.toDataURL("image/jpeg", 0.6);
              canvas.width = 0;
              canvas.height = 0;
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
 * Downscales an image Blob onto a small offscreen canvas (max width 240px, JPEG 0.6)
 * so storing thumbnails in IndexedDB never bloats memory or triggers QuotaExceededError.
 */
export async function createDownscaledImageThumbnail(
  blob: Blob,
  maxWidth = 240,
  quality = 0.6
): Promise<string | undefined> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    return await new Promise<string | undefined>((resolve) => {
      const img = new Image();
      let settled = false;
      const done = (val: string | undefined) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        img.onload = null;
        img.onerror = null;
        resolve(val);
      };

      const timeoutId = window.setTimeout(() => done(undefined), 5000);

      img.onload = () => {
        try {
          const naturalW = img.naturalWidth || maxWidth;
          const naturalH = img.naturalHeight || Math.round((maxWidth * 9) / 16);
          const scale = Math.min(1, maxWidth / naturalW);
          const w = Math.max(40, Math.round(naturalW * scale));
          const h = Math.max(40, Math.round(naturalH * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, w, h);
            const dataUrl = canvas.toDataURL("image/jpeg", quality);
            canvas.width = 0;
            canvas.height = 0;
            done(dataUrl);
            return;
          }
        } catch {
          // Ignore canvas error
        }
        done(undefined);
      };

      img.onerror = () => done(undefined);
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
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
